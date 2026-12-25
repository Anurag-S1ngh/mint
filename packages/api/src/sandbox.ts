import { DEMO_LIMITS, day, MAX_SENDS_PER_REPLAY } from "@mint/senders/limits";
import { sampleEvent, stripeSignature } from "@mint/senders/samples";
import { ALERT_AFTER } from "@mint/senders/timing";

import type { Context } from "./context";
import { DETAILS, type Details, PAYING_CUSTOMER } from "./details";
import { matching, NEWEST_FIRST, type Search } from "./search";

export type TestMode = "ok" | "fail" | "slow";

/** The senders and apps of this sandbox. ?1 is always the sandbox. */
const MY_SENDERS = "SELECT source FROM senders WHERE sandbox_id = ?1";
const TEST_SENDER = `${MY_SENDERS} AND kind = 'test'`;
const MY_APPS = "SELECT id FROM apps WHERE sandbox_id = ?1";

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
	events: number;
	delivered: number;
	waiting: number;
	needs_you: number;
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
					"SELECT kind, alert_url IS NOT NULL AS has_channel FROM sandboxes WHERE id = ?1",
				),
				this.query(
					`SELECT kind, address_key, secret, secret_version, held_count
				FROM senders WHERE sandbox_id = ?1`,
				),
				// Only what waits or stopped: those have an index, delivered has none.
				this.query(
					`SELECT id, name, test_mode, failing_since, last_failure, paused_at, next_probe_at,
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
		const { kind, has_channel } = one<{ kind: string; has_channel: number }>(
			sandbox,
		);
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
		return {
			demo: kind === "demo",
			stripe: {
				address: address("stripe"),
				// We made this one up. A real one is never shown again.
				secret: stripe.secret_version === 0 ? stripe.secret : null,
				held: stripe.held_count,
			},
			/** Takes events without a signature, and only for the test apps. */
			testAddress: address("test"),
			apps: (
				(apps?.results ?? []) as {
					id: string;
					name: string;
					test_mode: TestMode | null;
					failing_since: number | null;
					last_failure: string | null;
					paused_at: number | null;
					next_probe_at: number | null;
					waiting: number;
					needs_you: number;
				}[]
			).map((app) => {
				const outage = (kind: string) =>
					open.find((o) => o.app_id === app.id && o.kind === kind) ?? null;
				const down = outage("app_down");
				const since = down?.started_at ?? app.failing_since;
				return {
					...app,
					/** Null until it has failed for a moment, or was paused. */
					outage: down && down.recovered_at === null ? down : null,
					stuck: outage("stuck_events"),
					alert_at: since === null ? null : since + ALERT_AFTER,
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

	/** Goes through the real intake, exactly like an event from Stripe. */
	async sendSamples(count: number, now: number) {
		const sender = await this.query(
			"SELECT address_key, secret FROM senders WHERE sandbox_id = ?1 AND kind = 'stripe'",
		).first<{ address_key: string | null; secret: string | null }>();
		if (!sender?.address_key || !sender.secret) return null;
		const { address_key, secret } = sender;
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
				(SELECT json_group_array(json_object('app', app_id, 'status', status,
						'attempts', attempts, 'due_at', due_at))
					FROM deliveries WHERE event_id = e.id) AS deliveries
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
				status: "waiting" | "delivered" | "needs_you";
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
				`SELECT app_id, status, created_at, due_at, delivered_at, stopped_at
				FROM deliveries WHERE ${mine}`,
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
				status: "waiting" | "delivered" | "needs_you";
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
				o.recovered_at, o.settled_at, count(e.id) AS events,
				coalesce(sum(d.status = 'delivered'), 0) AS delivered,
				coalesce(sum(d.status = 'waiting'), 0) AS waiting,
				coalesce(sum(d.status = 'needs_you'), 0) AS needs_you,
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
				d.status, d.attempts, d.delivered_at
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
				status: "waiting" | "delivered" | "needs_you";
				attempts: number;
				delivered_at: number | null;
			}
		>();
		return { ...outage, rows: results };
	}

	/** Also those that had no channel to go to. Newest first. */
	async alerts() {
		const { results } = await this.query(
			`SELECT id, kind, text, created_at, sent_at FROM alerts
				WHERE app_id IN (${MY_APPS})
			UNION ALL
			SELECT id, kind, text, created_at, sent_at FROM sender_alerts
				WHERE source IN (${MY_SENDERS})
			ORDER BY created_at DESC LIMIT 50`,
		).all<{
			id: string;
			kind: string;
			text: string;
			created_at: number;
			sent_at: number | null;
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
