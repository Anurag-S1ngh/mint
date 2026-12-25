import { DEMO_LIMITS, day } from "@mint/senders/limits";

import type { Context } from "./context";
import { sampleEvent, stripeSignature } from "./samples";

export type TestMode = "ok" | "fail" | "slow";

/** The senders and apps of this sandbox. ?1 is always the sandbox. */
const MY_SENDERS = "SELECT source FROM senders WHERE sandbox_id = ?1";
const MY_APPS = "SELECT id FROM apps WHERE sandbox_id = ?1";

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
		const [sandbox, sender, apps, used] = await this.context.db.batch([
			this.query(
				"SELECT kind, alert_url IS NOT NULL AS has_channel FROM sandboxes WHERE id = ?1",
			),
			this.query(
				`SELECT address_key, secret, secret_version, held_count
				FROM senders WHERE sandbox_id = ?1`,
			),
			// Only what waits or stopped: those have an index, delivered has none.
			this.query(
				`SELECT id, name, test_mode, failing_since, paused_at, next_probe_at,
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
		]);
		const { kind, has_channel } = one<{ kind: string; has_channel: number }>(
			sandbox,
		);
		const stripe = one<{
			address_key: string | null;
			secret: string | null;
			secret_version: number;
			held_count: number;
		}>(sender);
		const today = (used?.results[0] ?? {}) as { events?: number };
		return {
			demo: kind === "demo",
			stripe: {
				address:
					stripe.address_key &&
					`${this.context.intakeUrl}/in/${stripe.address_key}/stripe`,
				// We made this one up. A real one is never shown again.
				secret: stripe.secret_version === 0 ? stripe.secret : null,
				held: stripe.held_count,
			},
			apps: (apps?.results ?? []) as {
				id: string;
				name: string;
				test_mode: TestMode | null;
				failing_since: number | null;
				paused_at: number | null;
				next_probe_at: number | null;
				waiting: number;
				needs_you: number;
			}[],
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

	/** Goes through the real intake, exactly like an event from Stripe. */
	async sendSamples(count: number, now: number) {
		const sender = await this.query(
			"SELECT address_key, secret FROM senders WHERE sandbox_id = ?1",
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
	async events(after?: { received_at: number; id: string }) {
		const { results } = await this.query(
			`SELECT id, event_id, received_at, held_reason, duplicates,
				verified_at IS NULL AS held, duplicate_of IS NOT NULL AS duplicate,
				(SELECT json_group_array(json_object('app', app_id, 'status', status,
						'attempts', attempts, 'due_at', due_at))
					FROM deliveries WHERE event_id = events.id) AS deliveries
			FROM events
			WHERE source IN (${MY_SENDERS}) AND (received_at, id) < (?2, ?3)
			ORDER BY received_at DESC, id DESC LIMIT 50`,
			after?.received_at ?? Number.MAX_SAFE_INTEGER,
			after?.id ?? "",
		).all<{
			id: string;
			event_id: string | null;
			received_at: number;
			held_reason: string | null;
			duplicates: number;
			held: number;
			duplicate: number;
			deliveries: string;
		}>();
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

	/** Everything we know about one event, or null. */
	async event(eventId: string) {
		const mine = `event_id = ?2 AND EXISTS (SELECT 1 FROM events
			WHERE id = ?2 AND source IN (${MY_SENDERS}))`;
		const [events, deliveries, attempts] = await this.context.db.batch([
			this.query(
				`SELECT id, event_id, received_at, verified_at, held_reason, duplicate_of,
					duplicates, headers, body
				FROM events WHERE id = ?2 AND source IN (${MY_SENDERS})`,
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
			| {
					id: string;
					event_id: string | null;
					received_at: number;
					verified_at: number | null;
					held_reason: string | null;
					duplicate_of: string | null;
					duplicates: number;
					headers: string;
					body: string | number[];
			  }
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
