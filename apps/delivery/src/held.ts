import { MAX_HELD_BYTES, MAX_HELD_EVENTS } from "@mint/senders/held";
import { loadSecret } from "@mint/senders/secret";
import { checkStripeEvent } from "@mint/senders/stripe";

/** At most this much per batch, to stay well inside a Worker's memory. */
const EVENTS_PER_BATCH = 50;
const BYTES_PER_BATCH = 5_000_000;
/** For events saved before we recorded sizes. */
const LARGEST_EVENT = 1_000_000;

const HELD = "verified_at IS NULL AND duplicate_of IS NULL";
/** Two halves, so each can use the index. Empty means it was never checked. */
const DUE = `source = ?1 AND ${HELD}
	AND (checked_version IS NULL OR checked_version < ?2)`;

type HeldEvent = {
	id: string;
	received_at: number;
	headers: string;
	body: string | ArrayBuffer;
};

/** Which senders have held events to check again, or someone to tell. */
export async function sendersToCheck(db: D1Database) {
	const { results } = await db
		.prepare(
			// Only senders that hold something, not every sender there is. The first
			// one also gets what an older version saved without counting it.
			`SELECT source FROM senders s WHERE source IN (
				SELECT source FROM senders WHERE held_count > 0
				UNION SELECT source FROM senders WHERE source = 'stripe'
				UNION SELECT source FROM sender_alerts
					WHERE sent_at IS NULL AND skipped_at IS NULL)
			AND (EXISTS (SELECT 1 FROM events
					WHERE source = s.source AND ${HELD} AND checked_version IS NULL)
				OR EXISTS (SELECT 1 FROM events
					WHERE source = s.source AND ${HELD} AND checked_version < s.secret_version)
				OR EXISTS (SELECT 1 FROM sender_alerts
					WHERE source = s.source AND sent_at IS NULL AND skipped_at IS NULL)
				OR (NOT EXISTS (SELECT 1 FROM sender_alerts
						WHERE source = s.source AND kind = 'held' AND since = s.alert_from)
					AND EXISTS (SELECT 1 FROM events
						WHERE source = s.source AND ${HELD}
							AND checked_version = s.secret_version
							AND received_at >= s.alert_from))
				OR (s.refused_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sender_alerts
					WHERE source = s.source AND kind = 'held_full' AND since = s.alert_from)))`,
		)
		.all<{ source: string }>();
	return results.map((row) => row.source);
}

/** One sender's held events: saved, but not proven to come from the sender. */
export class HeldEvents {
	constructor(
		private db: D1Database,
		private source: string,
		/** Used until the secret is changed for the first time. */
		private deployedSecret: string,
	) {}

	/** The recheck starts by itself: every held event is now out of date. */
	async setSecret(secret: string, now: number) {
		await this.db
			.prepare(
				`UPDATE senders SET secret = ?2, secret_version = secret_version + 1,
					alert_from = ?3, refused_at = NULL
				WHERE source = ?1`,
			)
			.bind(this.source, secret, now)
			.run();
	}

	async list() {
		const { results } = await this.db
			.prepare(
				`SELECT events.id, event_id, received_at, held_reason, held_size,
					checked_version IS NOT secret_version AS checking
				FROM events JOIN senders ON senders.source = events.source
				WHERE events.source = ? AND ${HELD}
				ORDER BY received_at`,
			)
			.bind(this.source)
			.all();
		return results;
	}

	/**
	 * Deletes exactly these held events for good. One that arrived since, or that
	 * still has to be checked, stays. Returns how many were deleted.
	 */
	async clear(ids: string[], now: number) {
		const [deleted] = await this.db.batch([
			this.db
				.prepare(
					`DELETE FROM events
					WHERE id IN (SELECT value FROM json_each(?2))
						AND source = ?1 AND ${HELD}
						AND checked_version =
							(SELECT secret_version FROM senders WHERE source = ?1)
					RETURNING id`,
				)
				.bind(this.source, JSON.stringify(ids)),
			this.db
				.prepare(
					"UPDATE senders SET alert_from = ?2, refused_at = NULL WHERE source = ?1",
				)
				.bind(this.source, now),
			this.recount(),
		]);
		return deleted?.results.length ?? 0;
	}

	/**
	 * Checks one batch again. Returns the apps that got something to deliver, or
	 * null when nothing is left to check.
	 */
	async recheck(now: number) {
		const { secret, version } = await loadSecret(
			this.db,
			this.source,
			this.deployedSecret,
		);
		const events = await this.nextBatch(version);
		if (events.length === 0) return null;

		const statements: D1PreparedStatement[] = [];
		for (const event of events) {
			const body =
				typeof event.body === "string"
					? new TextEncoder().encode(event.body)
					: new Uint8Array(event.body);
			const { eventId, heldReason } = await checkStripeEvent({
				header: JSON.parse(event.headers)["stripe-signature"] ?? null,
				body: body.buffer,
				text: typeof event.body === "string" ? event.body : null,
				secret,
				receivedAt: event.received_at,
			});
			if (eventId && !heldReason) {
				statements.push(...this.accept(event.id, eventId, version, now));
			} else {
				statements.push(this.keepHeld(event.id, eventId, heldReason, version));
			}
		}
		const results = await this.db.batch<{ app_id?: string }>([
			...statements,
			this.recount(),
		]);
		const appIds = results.flatMap(({ results }) =>
			results.flatMap((row) => row.app_id ?? []),
		);
		return [...new Set(appIds)];
	}

	/** Saves the alerts that are due, one of each kind until something changes. */
	async check(now: number) {
		const row = await this.db
			.prepare(
				`SELECT alert_from, refused_at,
					(SELECT count(*) FROM events
						WHERE source = s.source AND ${HELD}
							AND checked_version = s.secret_version
							AND received_at >= s.alert_from) AS held
				FROM senders s WHERE source = ?`,
			)
			.bind(this.source)
			.first<{ alert_from: number; refused_at: number | null; held: number }>();
		if (!row) return;
		const alerts: D1PreparedStatement[] = [];
		if (row.held > 0) {
			alerts.push(this.alert("held", heldText(row.held), row.alert_from, now));
		}
		if (row.refused_at !== null) {
			alerts.push(this.alert("held_full", FULL_TEXT, row.alert_from, now));
		}
		if (alerts.length > 0) await this.db.batch(alerts);
	}

	private async nextBatch(version: number) {
		const { results: due } = await this.db
			.prepare(
				`SELECT id, held_size FROM events WHERE ${DUE}
				ORDER BY received_at LIMIT ${EVENTS_PER_BATCH}`,
			)
			.bind(this.source, version)
			.all<{ id: string; held_size: number | null }>();
		let bytes = 0;
		const ids = due
			.filter((event, i) => {
				bytes += event.held_size ?? LARGEST_EVENT;
				return i === 0 || bytes <= BYTES_PER_BATCH;
			})
			.map((event) => event.id);
		if (ids.length === 0) return [];
		const { results } = await this.db
			.prepare(
				`SELECT id, received_at, headers, body FROM events
				WHERE id IN (SELECT value FROM json_each(?)) ORDER BY received_at`,
			)
			.bind(JSON.stringify(ids))
			.all<HeldEvent>();
		return results;
	}

	/**
	 * Accepts it, unless a copy was accepted already: the unique index decides,
	 * also between two held copies. Its 24 hours of retries start now.
	 */
	private accept(id: string, eventId: string, version: number, now: number) {
		const copy = `FROM events copy WHERE copy.source = ?1 AND copy.event_id = ?2
			AND copy.verified_at IS NOT NULL`;
		return [
			this.db
				.prepare(
					`UPDATE OR IGNORE events SET event_id = ?2, verified_at = ?3,
						deliveries_created_at = ?3, held_reason = NULL,
						checked_version = ?4
					WHERE id = ?1 AND ${HELD}`,
				)
				.bind(id, eventId, now, version),
			// Still held after that? Then it is a duplicate.
			this.db
				.prepare(
					`UPDATE events SET duplicates = duplicates + 1
					WHERE source = ?1 AND event_id = ?2 AND verified_at IS NOT NULL
						AND EXISTS (SELECT 1 FROM events held WHERE held.id = ?3
							AND held.verified_at IS NULL AND held.duplicate_of IS NULL)`,
				)
				.bind(this.source, eventId, id),
			this.db
				.prepare(
					`UPDATE events SET duplicate_of = (SELECT copy.id ${copy}),
						event_id = ?2, held_reason = NULL, checked_version = ?4
					WHERE id = ?3 AND ${HELD} AND EXISTS (SELECT 1 ${copy})`,
				)
				.bind(this.source, eventId, id, version),
			this.db
				.prepare(
					`INSERT INTO deliveries (event_id, app_id, created_at, due_at)
					SELECT events.id, app_sources.app_id, ?2, ?2
					FROM events
					JOIN app_sources ON app_sources.source = events.source
						AND app_sources.chosen_at <= events.received_at
					WHERE events.id = ?1 AND events.verified_at = ?2
					ON CONFLICT DO NOTHING
					RETURNING app_id`,
				)
				.bind(id, now),
		];
	}

	private keepHeld(
		id: string,
		eventId: string | null,
		reason: string | null,
		version: number,
	) {
		return this.db
			.prepare(
				`UPDATE events SET event_id = ?2, held_reason = ?3, checked_version = ?4,
					held_size = coalesce(held_size,
						length(CAST(body AS BLOB)) + length(CAST(headers AS BLOB)))
				WHERE id = ?1 AND ${HELD}`,
			)
			.bind(id, eventId, reason, version);
	}

	/** Counts from scratch, so a mistake in the count never lasts. */
	private recount() {
		return this.db
			.prepare(
				`UPDATE senders SET (held_count, held_bytes) = (
					SELECT count(*), coalesce(sum(held_size), 0) FROM events
					WHERE source = ?1 AND ${HELD})
				WHERE source = ?1`,
			)
			.bind(this.source);
	}

	private alert(
		kind: "held" | "held_full",
		text: string,
		since: number,
		now: number,
	) {
		return this.db
			.prepare(
				`INSERT INTO sender_alerts
					(id, source, kind, since, text, created_at, next_try_at)
				VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6) ON CONFLICT DO NOTHING`,
			)
			.bind(crypto.randomUUID(), this.source, kind, since, text, now);
	}
}

// Never put anything from an event in here: it can hold customers' details.
export function heldText(count: number) {
	const one = count === 1;
	return `${count} Stripe ${one ? "event is" : "events are"} held because we couldn't confirm ${one ? "it" : "they"} came from Stripe. ${one ? "It is" : "They are"} saved but not delivered. If you changed the signing secret in Stripe, update it in Mint and we'll check ${one ? "it" : "them"} again.`;
}

export const FULL_TEXT = `Too many Stripe events are held (the limit is ${MAX_HELD_EVENTS.toLocaleString("en")} events or ${MAX_HELD_BYTES / 1_000_000} MB), so we now refuse new ones we can't confirm. Stripe retries refused events for up to 3 days. Update the signing secret in Mint, or clear the held events. Events we can confirm still get through.`;
