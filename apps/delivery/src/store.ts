import type { Timing } from "@mint/senders/timing";

import type { Outcome } from "./send";
import { PAUSE_AFTER } from "./timing";

export type App = {
	id: string;
	url: string;
	secret: string;
	failing_since: number | null;
	last_failure: string | null;
	paused_at: number | null;
	next_probe_at: number | null;
	send_limit: number;
	replay_next_at: number;
	/** 1 while its sandbox uses the short waits. */
	sped_up: number;
	/** 1 while replayed events are waiting for their turn. */
	replaying: number;
};

export type Claimed = {
	eventId: string;
	attempt: number;
	/** Without the tries from before a replay. */
	attemptsThisTime: number;
	createdAt: number;
	headers: Record<string, string>;
	body: Uint8Array<ArrayBuffer>;
};

type ClaimedRow = {
	event_id: string;
	attempts: number;
	attempts_before: number;
	replay_id: string | null;
	created_at: number;
};

/** How long to wait, for an app `apps`: 1 means the short waits. */
export const IS_SPED_UP =
	"coalesce((SELECT sped_up FROM sandboxes WHERE id = apps.sandbox_id), 0) AS sped_up";

/** Leaves out an event that is still being sent. Its turn comes after that. */
const NEXT_REPLAYS = `
	SELECT q.rowid FROM replay_events q
	WHERE q.app_id = ?1 AND q.status = 'queued' AND NOT EXISTS (
		SELECT 1 FROM deliveries d WHERE d.event_id = q.event_id
			AND d.app_id = q.app_id AND d.status = 'waiting')`;

/** Every database read and write for one app's sender. */
export class Store {
	constructor(
		private db: D1Database,
		private appId: string,
	) {}

	loadApp() {
		return this.db
			.prepare(`SELECT *, ${IS_SPED_UP}, EXISTS (SELECT 1 FROM replay_events
					WHERE app_id = apps.id AND status = 'queued') AS replaying
				FROM apps WHERE id = ? AND removed_at IS NULL`)
			.bind(this.appId)
			.first<App>();
	}

	async claimDue(timing: Timing, limit: number, now: number) {
		const { results } = await this.claimStatement(
			timing,
			"due_at <= ?3 ORDER BY due_at",
			limit,
			now,
		).all<ClaimedRow>();
		return this.startAttempts(results, now);
	}

	/**
	 * Tests a paused app with the event that was tried longest ago, due or not.
	 * Taking turns stops one broken event from keeping the app paused.
	 */
	async claimProbe(timing: Timing, now: number) {
		const [claimed] = await this.db.batch<ClaimedRow>([
			this.claimStatement(timing, "1 ORDER BY last_attempt_at, due_at", 1, now),
			this.db
				.prepare("UPDATE apps SET next_probe_at = ? WHERE id = ?")
				.bind(now + timing.probeEvery, this.appId),
		]);
		return this.startAttempts(claimed?.results ?? [], now);
	}

	/**
	 * Starts the next replayed events: from here they are normal deliveries that
	 * are due now, with a new 24 hours. New events go first. A paused app gets one
	 * at a time, so there is always something to test it with.
	 */
	async startReplays(
		timing: Timing,
		count: number,
		paused: boolean,
		now: number,
	) {
		const [started, , , queue] = await this.db.batch<{ next: number | null }>([
			this.db
				.prepare(
					`UPDATE replay_events SET status = 'started', started_at = ?2
					WHERE rowid IN (${NEXT_REPLAYS} ORDER BY q.rowid LIMIT ?3)
						AND (SELECT replay_next_at FROM apps WHERE id = ?1) <= ?2
						AND NOT EXISTS (SELECT 1 FROM deliveries
							WHERE app_id = ?1 AND status = 'waiting' AND ${
								paused
									? "replay_id IS NOT NULL"
									: "due_at <= ?2 AND coalesce(claimed_until, 0) <= ?2"
							})
					RETURNING event_id`,
				)
				.bind(this.appId, now, count),
			this.db
				.prepare(
					`INSERT INTO deliveries (event_id, app_id, created_at, due_at, replay_id)
					SELECT event_id, app_id, ?2, ?2, replay_id FROM replay_events
					WHERE app_id = ?1 AND status = 'started' AND started_at = ?2
					ON CONFLICT DO UPDATE SET status = 'waiting',
						created_at = excluded.created_at, due_at = excluded.due_at,
						replay_id = excluded.replay_id, attempts_before = attempts,
						claimed_until = NULL, last_attempt_at = NULL,
						last_failed_at = NULL, stopped_at = NULL, retried_early = 0
					WHERE status <> 'waiting'`,
				)
				.bind(this.appId, now),
			this.db
				.prepare(
					`UPDATE apps SET replay_next_at = ?3 WHERE id = ?1 AND EXISTS (
						SELECT 1 FROM replay_events 
							WHERE app_id = ?1 AND status = 'started' AND started_at = ?2)`,
				)
				.bind(this.appId, now, now + timing.replayEvery),
			this.db
				.prepare(`SELECT (${NEXT_REPLAYS} LIMIT 1) AS next`)
				.bind(this.appId),
		]);
		return {
			started: started?.results.length ?? 0,
			more: queue?.results[0]?.next != null,
		};
	}

	private claimStatement(
		timing: Timing,
		which: string,
		limit: number,
		now: number,
	) {
		return this.db
			.prepare(
				`UPDATE deliveries
				SET attempts = attempts + 1, last_attempt_at = ?3, claimed_until = ?4
				WHERE app_id = ?1 AND event_id IN (
					SELECT event_id FROM deliveries
					WHERE app_id = ?1 AND status = 'waiting'
						AND coalesce(claimed_until, 0) <= ?3 AND ${which} LIMIT ?2)
				RETURNING event_id, attempts, attempts_before, replay_id, created_at`,
			)
			.bind(this.appId, limit, now, now + timing.claimFor);
	}

	/** Records each attempt before anything is sent, and fetches what to send. */
	private async startAttempts(
		rows: ClaimedRow[],
		now: number,
	): Promise<Claimed[]> {
		if (rows.length === 0) return [];
		const results = await this.db.batch<{
			headers: string;
			body: string | number[];
		}>([
			...rows.map((row) =>
				this.db
					.prepare("SELECT headers, body FROM events WHERE id = ?")
					.bind(row.event_id),
			),
			...rows.map((row) =>
				this.db
					.prepare(
						"INSERT INTO attempts (event_id, app_id, number, started_at, replay_id) VALUES (?, ?, ?, ?, ?)",
					)
					.bind(row.event_id, this.appId, row.attempts, now, row.replay_id),
			),
		]);
		return rows.map((row, i) => {
			const event = results[i]?.results[0];
			if (!event) throw new Error(`Event ${row.event_id} is missing`);
			return {
				eventId: row.event_id,
				attempt: row.attempts,
				attemptsThisTime: row.attempts - row.attempts_before,
				createdAt: row.created_at,
				headers: JSON.parse(event.headers),
				body:
					typeof event.body === "string"
						? new Uint8Array(Buffer.from(event.body))
						: new Uint8Array(event.body),
			};
		});
	}

	/** Also if its app was removed while it was on its way: it did arrive. */
	delivered(delivery: Claimed, outcome: Outcome, now: number) {
		return [
			this.db
				.prepare(
					`UPDATE deliveries
					SET status = 'delivered', delivered_at = coalesce(delivered_at, ?),
						claimed_until = NULL, stopped_at = NULL
					WHERE event_id = ? AND app_id = ? AND status <> 'delivered'`,
				)
				.bind(now, delivery.eventId, this.appId),
			this.finishAttempt(delivery, outcome, now),
		];
	}

	/** `retryAt` is null when we give up and the event needs a person. */
	failed(
		delivery: Claimed,
		outcome: Outcome,
		retryAt: number | null,
		now: number,
	) {
		return [
			this.db
				.prepare(
					`UPDATE deliveries
					SET status = ?1, due_at = coalesce(?2, due_at), last_failed_at = ?3,
						claimed_until = NULL, stopped_at = iif(?2 IS NULL, ?3, NULL)
					WHERE event_id = ?4 AND app_id = ?5 AND status = 'waiting'`,
				)
				.bind(
					retryAt === null ? "needs_you" : "waiting",
					retryAt,
					now,
					delivery.eventId,
					this.appId,
				),
			this.finishAttempt(delivery, outcome, now),
		];
	}

	private finishAttempt(delivery: Claimed, outcome: Outcome, now: number) {
		return this.db
			.prepare(
				`UPDATE attempts SET finished_at = ?, http_status = ?, error = ?, reply = ?
				WHERE event_id = ? AND app_id = ? AND number = ?`,
			)
			.bind(
				now,
				outcome.httpStatus,
				outcome.error,
				outcome.reply,
				delivery.eventId,
				this.appId,
				delivery.attempt,
			);
	}

	/**
	 * Makes waiting events due now. After a pause that is all of them. Otherwise
	 * each event gets this once, or a broken event would be sent again after
	 * every success.
	 */
	release(all: boolean, now: number) {
		return this.db
			.prepare(
				`UPDATE deliveries SET due_at = ?2, retried_early = 1
				WHERE app_id = ?1 AND status = 'waiting' AND due_at > ?2
					${all ? "" : "AND retried_early = 0"}`,
			)
			.bind(this.appId, now);
	}

	/** Writes nothing if it is all the same, as after most failures in a row. */
	saveHealth(app: App) {
		const health =
			"(failing_since, last_failure, paused_at, next_probe_at, send_limit)";
		return this.db
			.prepare(
				`UPDATE apps SET ${health} = (?1, ?2, ?3, ?4, ?5)
				WHERE id = ?6 AND removed_at IS NULL
					AND ${health} IS NOT (?1, ?2, ?3, ?4, ?5)`,
			)
			.bind(
				app.failing_since,
				app.last_failure,
				app.paused_at,
				app.next_probe_at,
				app.send_limit,
				this.appId,
			);
	}

	/** Only the reason: a paused app's next try may just have been moved. */
	saveFailure(reason: string | null) {
		return this.db
			.prepare(
				`UPDATE apps SET last_failure = ?2 WHERE id = ?1
					AND removed_at IS NULL AND last_failure IS NOT ?2`,
			)
			.bind(this.appId, reason);
	}

	/** While an app is paused its events aren't tried, so their time runs out here. */
	giveUpOnOld(timing: Timing, now: number) {
		return this.db
			.prepare(
				`UPDATE deliveries SET status = 'needs_you', stopped_at = ?3
				WHERE app_id = ?1 AND status = 'waiting' AND created_at <= ?2
					AND coalesce(claimed_until, 0) <= ?3`,
			)
			.bind(this.appId, now - timing.giveUpAfter, now);
	}

	async enoughFailuresToPause(failingSince: number) {
		const row = await this.db
			.prepare(
				`SELECT count(*) AS failed FROM (
					SELECT 1 FROM deliveries
					WHERE app_id = ? AND status = 'waiting' AND last_failed_at >= ?
					LIMIT ?)`,
			)
			.bind(this.appId, failingSince, PAUSE_AFTER)
			.first<{ failed: number }>();
		return (row?.failed ?? 0) >= PAUSE_AFTER;
	}

	/** When there is something to do next, or null if nothing is waiting. */
	async nextDueAt(app: App) {
		const row = await this.db
			.prepare(
				`SELECT min(max(due_at, coalesce(claimed_until, 0))) AS due_at
				FROM deliveries WHERE app_id = ? AND status = 'waiting'`,
			)
			.bind(this.appId)
			.first<{ due_at: number | null }>();
		if (row?.due_at == null) return null;
		return app.paused_at === null ? row.due_at : (app.next_probe_at ?? 0);
	}

	save(statements: D1PreparedStatement[]) {
		return this.db.batch(statements);
	}
}
