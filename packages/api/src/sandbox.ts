import {
	CODES_PER_DAY,
	DEMO_LIMITS,
	day,
	MAX_SENDS_PER_REPLAY,
	OWN_APPS,
} from "@mint/senders/limits";
import { sampleEvent, stripeSignature } from "@mint/senders/samples";
import { timingFor } from "@mint/senders/timing";

import type { Context } from "./context";
import { DETAILS, type Details, PAYING_CUSTOMER } from "./details";
import { newCode, newSecret } from "./keys";
import { matching, NEWEST_FIRST, type Search } from "./search";

export type TestMode = "ok" | "fail" | "slow";
export type SenderKind = "stripe" | "test";

const CODE_WORKS_FOR = 30 * 60_000;
/**
 * Cloudflare's own answer when a name doesn't exist or points to a private
 * address. No app saw the request.
 */
const UNREACHABLE = 530;

/** With a million codes, this many guesses get nobody in. */
const GUESSES = 5;

/** The senders and apps of this sandbox. ?1 is always the sandbox. */
const MY_SENDERS = "SELECT source FROM senders WHERE sandbox_id = ?1";
const TEST_SENDER = `${MY_SENDERS} AND kind = 'test'`;
const MY_APPS = "SELECT id FROM apps WHERE sandbox_id = ?1";

/** Its own app with ID ?2. The test apps stay. */
const MY_OWN_APP = `${MY_APPS} AND id = ?2 AND test_mode IS NULL
	AND removed_at IS NULL`;
const OWN_APPS_COUNT = `SELECT count(*) AS own FROM apps
	WHERE sandbox_id = ?1 AND test_mode IS NULL AND removed_at IS NULL`;

type DeliveryStatus = "waiting" | "delivered" | "needs_you" | "removed";
/** What a removed app never got needs nobody any more. */
const STATUS = `iif(d.status = 'needs_you' AND EXISTS (SELECT 1 FROM apps
	WHERE id = d.app_id AND removed_at IS NOT NULL), 'removed', d.status)`;

/**
 * The outages to show, and what they held up. We save an outage's events when
 * the app is back, so while it is down they are the ones that wait. ?2 is one
 * outage, or empty for the latest.
 */
const HELD_UP = `
	shown AS (SELECT * FROM outages
		WHERE app_id IN (${MY_APPS}) AND (?2 IS NULL OR id = ?2)
		ORDER BY started_at DESC LIMIT 20),
	held_up AS (
		SELECT outage_id, event_id FROM outage_events
			WHERE outage_id IN (SELECT id FROM shown)
		UNION SELECT s.id, d.event_id FROM shown s
			JOIN deliveries d ON d.app_id = s.app_id AND d.status = 'waiting'
			WHERE s.kind = 'app_down' AND s.recovered_at IS NULL)`;

type OutageRow = {
	id: string;
	app_id: string;
	app: string;
	kind: "app_down" | "stuck_events";
	started_at: number;
	recovered_at: number | null;
	settled_at: number | null;
	sped_up: number;
	events: number;
	delivered: number;
	waiting: number;
	needs_you: number;
	/** Its app was removed before they got there. */
	removed: number;
	/** Different people who paid in one of these events. */
	customers: number;
};

/**
 * Everything a visitor can see or change in the database. Each statement names
 * the sandbox itself, so an ID from another one finds nothing.
 */
export class Sandbox {
	constructor(
		private context: Context,
		readonly id: string,
	) {}

	private query(sql: string, ...values: unknown[]) {
		return this.context.db.prepare(sql).bind(this.id, ...values);
	}

	async overview(now: number) {
		const [sandbox, senders, apps, used, outages] = await this.context.db.batch(
			[
				this.query(
					`SELECT kind, sped_up, alert_url IS NOT NULL AS has_channel
					FROM sandboxes WHERE id = ?1`,
				),
				this.query(
					`SELECT kind, address_key, secret, secret_version, held_count
				FROM senders WHERE sandbox_id = ?1`,
				),
				// Only what waits or stopped: those have an index, delivered has none.
				this.query(
					`SELECT id, name, test_mode, failing_since, last_failure, paused_at, next_probe_at, removed_at,
					(SELECT count(*) FROM deliveries
						WHERE app_id = apps.id AND status = 'waiting') AS waiting,
					(SELECT count(*) FROM deliveries
						WHERE app_id = apps.id AND status = 'needs_you') AS needs_you
				FROM apps WHERE sandbox_id = ?1 ORDER BY added_at, name`,
				),
				this.query(
					"SELECT events, bytes FROM usage WHERE sandbox_id = ?1 AND day = ?2",
					day(now),
				),
				this.query(
					`SELECT o.id, o.app_id, o.kind, o.started_at, o.recovered_at,
					(SELECT max(created_at) FROM alerts WHERE outage_id = o.id) AS alerted_at
				FROM outages o
				WHERE o.app_id IN (${MY_APPS}) AND o.settled_at IS NULL`,
				),
			],
		);
		const { kind, sped_up, has_channel } = one<{
			kind: string;
			sped_up: number;
			has_channel: number;
		}>(sandbox);
		const { alertAfter, remindAfter, giveUpAfter, probeEvery, replyWithin } =
			timingFor(sped_up);
		const addresses = (senders?.results ?? []) as {
			kind: "stripe" | "test";
			address_key: string | null;
			secret: string | null;
			secret_version: number;
			held_count: number;
		}[];
		const address = (kind: "stripe" | "test") => {
			const key = addresses.find((s) => s.kind === kind)?.address_key;
			return key ? `${this.context.intakeUrl}/in/${key}/${kind}` : null;
		};
		const stripe = addresses.find((sender) => sender.kind === "stripe");
		if (!stripe) throw new Error("This sandbox has no Stripe address");
		const open = (outages?.results ?? []) as {
			id: string;
			app_id: string;
			kind: "app_down" | "stuck_events";
			started_at: number;
			recovered_at: number | null;
			alerted_at: number | null;
		}[];
		const today = (used?.results[0] ?? {}) as { events?: number };
		const everyApp = (apps?.results ?? []) as {
			id: string;
			name: string;
			test_mode: TestMode | null;
			failing_since: number | null;
			last_failure: string | null;
			paused_at: number | null;
			next_probe_at: number | null;
			removed_at: number | null;
			waiting: number;
			needs_you: number;
		}[];
		return {
			demo: kind === "demo",
			spedUp: sped_up === 1,
			/** In milliseconds. */
			waits: { alertAfter, remindAfter, giveUpAfter, probeEvery, replyWithin },
			stripe: {
				address: address("stripe"),
				// We made this one up. A real one is never shown again.
				secret: stripe.secret_version === 0 ? stripe.secret : null,
				held: stripe.held_count,
			},
			/** Takes events without a signature, and only for the test apps. */
			testAddress: address("test"),
			/** Only to name them where past events do. */
			removedApps: everyApp
				.filter((app) => app.removed_at !== null)
				.map(({ id, name }) => ({ id, name })),
			apps: everyApp
				.filter((app) => app.removed_at === null)
				.map((app) => {
					const outage = (kind: string) =>
						open.find((o) => o.app_id === app.id && o.kind === kind) ?? null;
					const down = outage("app_down");
					const since = down?.started_at ?? app.failing_since;
					return {
						...app,
						/** Null until it has failed for a moment, or was paused. */
						outage: down && down.recovered_at === null ? down : null,
						stuck: outage("stuck_events"),
						alert_at: since === null ? null : since + alertAfter,
					};
				}),
			hasAlertChannel: has_channel === 1,
			today: { events: today.events ?? 0, most: DEMO_LIMITS.events },
		};
	}

	/**
	 * How a test app answers from the very next event on. A paused app is also
	 * tested right away, or that next event would wait up to a minute.
	 */
	async setMode(appId: string, mode: TestMode, now: number) {
		const { results } = await this.query(
			`UPDATE apps SET test_mode = ?3, test_mode_at = ?4,
				next_probe_at = iif(?3 <> 'fail' AND paused_at IS NOT NULL, ?4, next_probe_at)
			WHERE sandbox_id = ?1 AND id = ?2 AND test_mode IS NOT NULL
			RETURNING id`,
			appId,
			mode,
			now,
		).all();
		if (results.length === 0) return false;
		if (mode !== "fail") await this.context.delivery.wake([appId]);
		return true;
	}

	/** Tries a failing app now instead of when its next try is due. */
	async tryNow(appId: string, now: number) {
		const failing = `SELECT id FROM apps WHERE sandbox_id = ?1 AND id = ?2
			AND failing_since IS NOT NULL`;
		const [app] = await this.context.db.batch([
			this.query(failing, appId),
			this.query(
				`UPDATE apps SET next_probe_at = ?3
				WHERE id IN (${failing}) AND paused_at IS NOT NULL
					AND next_probe_at > ?3`,
				appId,
				now,
			),
			// One is enough: if it gets through, all the others follow.
			this.query(
				`UPDATE deliveries SET due_at = ?3 WHERE (event_id, app_id) IN (
					SELECT event_id, app_id FROM deliveries
					WHERE app_id IN (${failing} AND paused_at IS NULL)
						AND status = 'waiting' ORDER BY due_at LIMIT 1)
					AND due_at > ?3`,
				appId,
				now,
			),
		]);
		if (!app?.results.length) return false;
		await this.context.delivery.wake([appId]);
		return true;
	}

	/**
	 * Retries and alerts with short waits, or back to normal. Never while
	 * something waits or fails: its times would change halfway.
	 */
	async setSpeed(spedUp: boolean, now: number) {
		const { results } = await this.query(
			`UPDATE sandboxes SET sped_up = ?2, last_used_at = ?3
			WHERE id = ?1 AND kind = 'demo' AND NOT EXISTS (
				SELECT 1 FROM apps a WHERE a.sandbox_id = ?1 AND (
					a.failing_since IS NOT NULL
					OR EXISTS (SELECT 1 FROM deliveries
						WHERE app_id = a.id AND status = 'waiting')
					OR EXISTS (SELECT 1 FROM replay_events
						WHERE app_id = a.id AND status = 'queued')
					OR EXISTS (SELECT 1 FROM outages
						WHERE app_id = a.id AND settled_at IS NULL)))
			RETURNING id`,
			spedUp ? 1 : 0,
			now,
		).all();
		return results.length > 0;
	}

	/** What the setup page needs and the other pages don't. */
	async setup() {
		const [last, channel, chosen, own, pending] = await this.context.db.batch([
			this.query(
				`SELECT received_at, verified_at IS NULL AS held FROM events
				WHERE source = (${MY_SENDERS} AND kind = 'stripe')
				ORDER BY received_at DESC LIMIT 1`,
			),
			// Never the address itself: whoever has it can post there.
			this.query(
				`SELECT iif(alert_url LIKE 'https://hooks.slack.com/%', 'Slack', 'Discord')
					AS name FROM sandboxes WHERE id = ?1 AND alert_url IS NOT NULL`,
			),
			this.query(
				`SELECT c.app_id AS app, s.kind AS sender
				FROM app_sources c JOIN senders s ON s.source = c.source
				WHERE s.sandbox_id = ?1`,
			),
			this.query(
				`SELECT id, name, url, secret FROM apps
				WHERE sandbox_id = ?1 AND test_mode IS NULL AND removed_at IS NULL
				ORDER BY added_at`,
			),
			this.query(
				`SELECT name, url, secret FROM new_apps
				WHERE sandbox_id = ?1 AND code IS NOT NULL`,
			),
		]);
		type OwnApp = { name: string; url: string; secret: string };
		return {
			/** The latest event at the Stripe address. */
			last: (last?.results[0] ?? null) as {
				received_at: number;
				held: number;
			} | null,
			channel:
				(channel?.results[0] as { name: string } | undefined)?.name ?? null,
			chosen: (chosen?.results ?? []) as { app: string; sender: SenderKind }[],
			/** Apps that aren't our test apps. Their secrets are ours, not Stripe's. */
			ownApps: (own?.results ?? []) as (OwnApp & { id: string })[],
			mostOwnApps: OWN_APPS,
			/** Waits for its code. */
			newApp: (pending?.results[0] ?? null) as OwnApp | null,
		};
	}

	/**
	 * Sends a code to an app that isn't here yet. `url` has been checked. Asking
	 * again for the same address keeps its signing secret.
	 */
	async askForCode(name: string, url: string, now: number) {
		const [apps, saved] = await this.context.db.batch([
			this.query(OWN_APPS_COUNT),
			this.query(
				`INSERT INTO new_apps
					(sandbox_id, app_id, name, url, secret, code, sent_at, day)
				SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8 WHERE ${OWN_APPS} > (${OWN_APPS_COUNT})
				ON CONFLICT DO UPDATE SET app_id = excluded.app_id,
					name = excluded.name, url = excluded.url, code = excluded.code,
					secret = iif(url = excluded.url, secret, excluded.secret),
					sent_at = excluded.sent_at, guesses = 0,
					day = excluded.day, codes = iif(day = excluded.day, codes + 1, 1)
				WHERE day <> excluded.day OR codes < ${CODES_PER_DAY}
				RETURNING app_id AS id, url, secret, code`,
				crypto.randomUUID(),
				name,
				url,
				newSecret(),
				newCode(),
				now,
				day(now),
			),
		]);
		const app = saved?.results[0] as
			| { id: string; url: string; secret: string; code: string }
			| undefined;
		if (!app) {
			return one<{ own: number }>(apps).own >= OWN_APPS
				? { error: `A demo can have ${OWN_APPS} apps of its own.` }
				: {
						error: `You can ask for ${CODES_PER_DAY} codes a day. Try again tomorrow.`,
					};
		}
		const { status, error } = await this.context.delivery.sendCode(app);
		const unreachable = status === UNREACHABLE;
		if (status === null || unreachable) {
			await this.query(
				"UPDATE new_apps SET code = NULL WHERE sandbox_id = ?1 AND app_id = ?2",
				app.id,
			).run();
			return {
				error: unreachable
					? "We couldn't reach this address. Check it and try again."
					: `We couldn't send the code. ${error}.`,
			};
		}
		return { status };
	}

	/** Adds the new app if this is its code. It gets Stripe's events from now on. */
	async enterCode(code: string, now: number) {
		const [guessed, added] = await this.context.db.batch([
			this.query(
				`UPDATE new_apps SET guesses = guesses + 1 WHERE sandbox_id = ?1
				RETURNING guesses <= ${GUESSES} AND code IS NOT NULL
					AND sent_at > ?2 AS works`,
				now - CODE_WORKS_FOR,
			),
			this.query(
				`INSERT INTO apps (id, sandbox_id, name, url, secret, added_at)
				SELECT app_id, sandbox_id, name, url, secret, ?3 FROM new_apps
				WHERE sandbox_id = ?1 AND code = ?2 AND guesses <= ${GUESSES}
					AND sent_at > ?4
				RETURNING id`,
				code,
				now,
				now - CODE_WORKS_FOR,
			),
			// The database clock decides, as for every choice of a sender.
			this.query(
				`INSERT INTO app_sources (source, app_id, chosen_at)
				SELECT s.source, a.id, CAST(unixepoch('subsec') * 1000 AS INTEGER)
				FROM new_apps n JOIN apps a ON a.id = n.app_id
				JOIN senders s ON s.sandbox_id = n.sandbox_id AND s.kind = 'stripe'
				WHERE n.sandbox_id = ?1`,
			),
			this.query(
				`DELETE FROM new_apps WHERE sandbox_id = ?1
					AND app_id IN (${MY_APPS})`,
			),
		]);
		if (added?.results.length) return { added: true };
		const guess = guessed?.results[0] as { works: number } | undefined;
		return {
			error: guess?.works
				? "This isn't the code we sent."
				: "This code doesn't work any more. Send a new one.",
		};
	}

	/**
	 * Stops everything for one of its own apps, and keeps what already happened.
	 * In one transaction, so nothing is left waiting for an app that is gone.
	 */
	async removeApp(appId: string, now: number) {
		const removing = (sql: string) => this.query(sql, appId, now);
		const results = await this.context.db.batch([
			// As when it recovers: the report must show what the outage held up.
			this.query(
				`INSERT INTO outage_events (outage_id, event_id)
				SELECT o.id, d.event_id FROM outages o
				JOIN deliveries d ON d.app_id = o.app_id AND d.status = 'waiting'
				WHERE o.app_id IN (${MY_OWN_APP}) AND o.kind = 'app_down'
					AND o.recovered_at IS NULL AND o.settled_at IS NULL
				ON CONFLICT DO NOTHING`,
				appId,
			),
			removing(
				`UPDATE outages SET settled_at = ?3
				WHERE app_id IN (${MY_OWN_APP}) AND settled_at IS NULL`,
			),
			removing(
				`UPDATE alerts SET skipped_at = ?3, last_error = 'The app was removed'
				WHERE app_id IN (${MY_OWN_APP})
					AND sent_at IS NULL AND skipped_at IS NULL`,
			),
			this.query(
				`UPDATE replay_events SET status = 'cancelled'
				WHERE app_id IN (${MY_OWN_APP}) AND status = 'queued'`,
				appId,
			),
			removing(
				`UPDATE deliveries SET status = 'needs_you', stopped_at = ?3
				WHERE app_id IN (${MY_OWN_APP}) AND status = 'waiting'`,
			),
			this.query(
				`DELETE FROM app_sources WHERE app_id IN (${MY_OWN_APP})`,
				appId,
			),
			// Last, because the others look for an app that isn't removed yet.
			removing(
				`UPDATE apps SET removed_at = ?3, failing_since = NULL,
					last_failure = NULL, paused_at = NULL, next_probe_at = NULL
				WHERE id IN (${MY_OWN_APP}) RETURNING id`,
			),
		]);
		return Boolean(results.at(-1)?.results.length);
	}

	/**
	 * Whether an app gets a sender's events, from now on. Those already waiting
	 * for it still go out. Only test apps can get unsigned test events.
	 */
	async chooseSender(appId: string, sender: SenderKind, on: boolean) {
		const pair = `FROM senders s JOIN apps a ON a.sandbox_id = s.sandbox_id
			WHERE s.sandbox_id = ?1 AND a.id = ?2 AND s.kind = ?3
				AND a.removed_at IS NULL
				AND (s.kind <> 'test' OR a.test_mode IS NOT NULL)`;
		const [found] = await this.context.db.batch([
			this.query(`SELECT 1 ${pair}`, appId, sender),
			this.query(
				on
					? `INSERT INTO app_sources (source, app_id, chosen_at)
						SELECT s.source, a.id, CAST(unixepoch('subsec') * 1000 AS INTEGER)
						${pair} ON CONFLICT DO NOTHING`
					: `DELETE FROM app_sources WHERE (source, app_id) IN (
						SELECT s.source, a.id ${pair})`,
				appId,
				sender,
			),
		]);
		return Boolean(found?.results.length);
	}

	/**
	 * Goes through the real intake, exactly like an event from Stripe. Signed
	 * with another secret than ours, it is held.
	 */
	async sendSamples(count: number, now: number, otherSecret?: string) {
		const sender = await this.query(
			"SELECT address_key, secret FROM senders WHERE sandbox_id = ?1 AND kind = 'stripe'",
		).first<{ address_key: string | null; secret: string | null }>();
		if (!sender?.address_key || !sender.secret) return null;
		const { address_key } = sender;
		const secret = otherSecret ?? sender.secret;
		const replies = await Promise.all(
			Array.from({ length: count }, async () => {
				const body = JSON.stringify(sampleEvent(now));
				const response = await this.context.intake.fetch(
					`${this.context.intakeUrl}/in/${address_key}/stripe`,
					{
						method: "POST",
						headers: {
							"content-type": "application/json",
							"stripe-signature": await stripeSignature(body, secret, now),
						},
						body,
					},
				);
				return (await response.json()) as { id?: string; error?: string };
			}),
		);
		return {
			saved: replies.flatMap((reply) => reply.id ?? []),
			/** The first reason, if any were refused. */
			error: replies.find((reply) => reply.error)?.error ?? null,
		};
	}

	/** Newest first, 50 at a time. `after` is the last one of the page before. */
	async events(search: Search, after?: { received_at: number; id: string }) {
		const { sql, values } = matching(search, 50, after);
		const { results } = await this.query(
			`SELECT e.id, e.event_id, e.received_at, e.held_reason, e.duplicates,
				e.verified_at IS NULL AS held, e.duplicate_of IS NOT NULL AS duplicate,
				e.source = (${TEST_SENDER}) AS test, length(e.body) AS size, ${DETAILS},
				(SELECT json_group_array(json_object('app', app_id, 'status', ${STATUS},
						'attempts', attempts, 'due_at', due_at))
					FROM deliveries d WHERE event_id = e.id) AS deliveries
			FROM events e WHERE e.id IN (${sql}) ORDER BY ${NEWEST_FIRST}`,
			...values,
		).all<
			Details & {
				id: string;
				event_id: string | null;
				received_at: number;
				held_reason: string | null;
				duplicates: number;
				held: number;
				duplicate: number;
				test: number;
				size: number;
				deliveries: string;
			}
		>();
		return results.map((event) => ({
			...event,
			deliveries: JSON.parse(event.deliveries) as {
				app: string;
				status: DeliveryStatus;
				attempts: number;
				due_at: number;
			}[],
		}));
	}

	/** Every match that can be sent again, up to what one replay may have. */
	async eventIds(search: Search) {
		const { sql, values } = matching(search, MAX_SENDS_PER_REPLAY);
		const { results } = await this.query(
			`SELECT id FROM events e WHERE e.id IN (${sql})
				AND e.verified_at IS NOT NULL`,
			...values,
		).all<{ id: string }>();
		return results.map((event) => event.id);
	}

	/** Everything we know about one event, or null. */
	async event(eventId: string) {
		const mine = `event_id = ?2 AND EXISTS (SELECT 1 FROM events
			WHERE id = ?2 AND source IN (${MY_SENDERS}))`;
		const [events, deliveries, attempts] = await this.context.db.batch([
			this.query(
				`SELECT e.id, e.event_id, e.received_at, e.verified_at, e.held_reason,
					e.duplicate_of, e.duplicates, e.headers, e.body,
					e.source = (${TEST_SENDER}) AS test, ${DETAILS}
				FROM events e WHERE e.id = ?2 AND e.source IN (${MY_SENDERS})`,
				eventId,
			),
			this.query(
				`SELECT app_id, ${STATUS} AS status, created_at, due_at, delivered_at,
					stopped_at
				FROM deliveries d WHERE ${mine}`,
				eventId,
			),
			this.query(
				`SELECT app_id, number, started_at, finished_at, http_status, error,
					reply, replay_id
				FROM attempts WHERE ${mine} ORDER BY started_at, number`,
				eventId,
			),
		]);
		const event = events?.results[0] as
			| (Details & {
					test: number;
					id: string;
					event_id: string | null;
					received_at: number;
					verified_at: number | null;
					held_reason: string | null;
					duplicate_of: string | null;
					duplicates: number;
					headers: string;
					body: string | number[];
			  })
			| undefined;
		if (!event) return null;
		return {
			...event,
			headers: JSON.parse(event.headers) as Record<string, string>,
			body:
				typeof event.body === "string"
					? event.body
					: new TextDecoder().decode(new Uint8Array(event.body)),
			deliveries: (deliveries?.results ?? []) as {
				app_id: string;
				status: DeliveryStatus;
				created_at: number;
				due_at: number;
				delivered_at: number | null;
				stopped_at: number | null;
			}[],
			attempts: (attempts?.results ?? []) as {
				app_id: string;
				number: number;
				started_at: number;
				finished_at: number | null;
				http_status: number | null;
				error: string | null;
				reply: string | null;
				replay_id: string | null;
			}[],
		};
	}

	/** The latest 20, or just one. */
	async outages(only?: string) {
		const { results } = await this.query(
			`WITH ${HELD_UP}
			SELECT o.id, o.app_id, apps.name AS app, o.kind, o.started_at,
				o.recovered_at, o.settled_at, o.sped_up, count(e.id) AS events,
				coalesce(sum(d.status = 'delivered'), 0) AS delivered,
				coalesce(sum(d.status = 'waiting'), 0) AS waiting,
				coalesce(sum(${STATUS} = 'needs_you'), 0) AS needs_you,
				coalesce(sum(${STATUS} = 'removed'), 0) AS removed,
				count(DISTINCT ${PAYING_CUSTOMER}) AS customers
			FROM shown o JOIN apps ON apps.id = o.app_id
			LEFT JOIN held_up h ON h.outage_id = o.id
			LEFT JOIN events e ON e.id = h.event_id
			LEFT JOIN deliveries d ON d.event_id = h.event_id AND d.app_id = o.app_id
			GROUP BY o.id ORDER BY o.started_at DESC`,
			only ?? null,
		).all<OutageRow>();
		return results;
	}

	/** One outage and the events it held up: what needs a person comes first. */
	async report(id: string) {
		const [outage] = await this.outages(id);
		if (!outage) return null;
		const { results } = await this.query(
			`WITH ${HELD_UP}
			SELECT e.id, e.event_id, e.received_at, ${DETAILS},
				${PAYING_CUSTOMER} IS NOT NULL AS paid,
				e.source = (${TEST_SENDER}) AS test,
				${STATUS} AS status, d.attempts, d.delivered_at
			FROM held_up h JOIN events e ON e.id = h.event_id
			JOIN deliveries d ON d.event_id = h.event_id AND d.app_id = ?3
			ORDER BY d.status = 'needs_you' DESC, d.status = 'waiting' DESC,
				e.received_at, e.id LIMIT ${MAX_SENDS_PER_REPLAY}`,
			id,
			outage.app_id,
		).all<
			Details & {
				id: string;
				event_id: string | null;
				received_at: number;
				paid: number;
				test: number;
				status: DeliveryStatus;
				attempts: number;
				delivered_at: number | null;
			}
		>();
		return { ...outage, rows: results };
	}

	/** Also those that had no channel to go to. Newest first. */
	async alerts() {
		const { results } = await this.query(
			`SELECT id, kind, text, created_at, sent_at, skipped_at, last_error
				FROM alerts
				WHERE app_id IN (${MY_APPS})
			UNION ALL
			SELECT id, kind, text, created_at, sent_at, skipped_at, last_error
				FROM sender_alerts
				WHERE source IN (${MY_SENDERS})
			ORDER BY created_at DESC LIMIT 50`,
		).all<{
			id: string;
			kind: string;
			text: string;
			created_at: number;
			sent_at: number | null;
			skipped_at: number | null;
			last_error: string | null;
		}>();
		return results;
	}

	async setAlertChannel(url: string | null) {
		await this.query(
			"UPDATE sandboxes SET alert_url = ?2 WHERE id = ?1",
			url,
		).run();
	}
}

function one<T>(result: D1Result | undefined) {
	const row = result?.results[0];
	if (!row) throw new Error("This sandbox is missing a part");
	return row as T;
}
