import {
	DEMO_LIMITS,
	MAX_SENDS_PER_REPLAY,
	startOfDay,
} from "@mint/senders/limits";
import type { Choice, Outage, Preview, Progress } from "@mint/senders/replay";

import { REPLAY_PER_SECOND } from "./timing";

/** Returns what is wrong with a choice, or null. It comes from outside. */
export function problemWith(choice: Choice) {
	const ids = (list: unknown) =>
		Array.isArray(list) &&
		list.length > 0 &&
		list.length <= MAX_SENDS_PER_REPLAY &&
		list.every((id) => typeof id === "string");
	if (!choice || !ids(choice.apps)) return "Choose at least one app.";
	const { events, outage, from, to } = choice;
	const hasRange = from !== undefined || to !== undefined;
	const ways = [events !== undefined, outage !== undefined, hasRange];
	if (ways.filter(Boolean).length !== 1) {
		return "Choose events, an outage or a time range.";
	}
	if (events !== undefined && !ids(events)) {
		return `Choose 1 to ${MAX_SENDS_PER_REPLAY} events.`;
	}
	if (outage !== undefined && typeof outage !== "string") {
		return "Choose an outage.";
	}
	if (hasRange && !(Number.isFinite(from) && Number(to) > Number(from))) {
		return "The end of the time range must be after its start.";
	}
	return null;
}

/** Sends this sandbox asked for since midnight, without the cancelled ones. */
const SENT_TODAY = `
	SELECT count(*) FROM replays r JOIN replay_events e ON e.replay_id = r.id
	WHERE r.sandbox_id = ?7 AND r.created_at >= ?8 AND e.status <> 'cancelled'`;

/** Every chosen event with every chosen app, and how that delivery is doing. */
const CHOSEN = `
	mine AS (SELECT source, kind FROM senders WHERE sandbox_id = ?7),
	chosen AS (
		SELECT e.id AS event_id, a.id AS app_id, e.received_at,
			e.verified_at IS NULL AS held,
			coalesce(d.status = 'waiting', 0) OR (a.id, e.id) IN (
				SELECT app_id, event_id FROM replay_events WHERE status = 'queued'
					AND app_id IN (SELECT value FROM json_each(?1))) AS on_its_way,
			d.delivered_at IS NOT NULL AS delivered
		FROM events e
		JOIN apps a ON a.sandbox_id = ?7 AND a.removed_at IS NULL
			AND a.id IN (SELECT value FROM json_each(?1))
			-- Anyone can make up a test event, so only test apps get them.
			AND (a.test_mode IS NOT NULL
				OR e.source NOT IN (SELECT source FROM mine WHERE kind = 'test'))
		LEFT JOIN deliveries d ON d.event_id = e.id AND d.app_id = a.id
		WHERE e.duplicate_of IS NULL
			AND e.source IN (SELECT source FROM mine) AND e.id IN (
			SELECT value FROM json_each(?2)
			UNION SELECT id FROM events WHERE source IN (SELECT source FROM mine)
				AND event_id IN (SELECT value FROM json_each(?2))
				AND verified_at IS NOT NULL
			UNION SELECT event_id FROM outage_events WHERE outage_id = ?3
			UNION SELECT id FROM events WHERE source IN (SELECT source FROM mine)
				AND received_at >= ?4 AND received_at < ?5)
	),
	sendable AS (
		SELECT * FROM chosen
		WHERE NOT held AND NOT on_its_way AND (?6 OR NOT delivered))`;

const parameters = (choice: Choice, sandboxId: string) => [
	JSON.stringify(choice.apps),
	JSON.stringify(choice.events ?? []),
	choice.outage ?? null,
	choice.from ?? null,
	choice.to ?? null,
	choice.includeDelivered || choice.events ? 1 : 0,
	sandboxId,
];

/** One sandbox sending events again because a person asked for it. */
export class Replays {
	constructor(
		private db: D1Database,
		private sandboxId: string,
	) {}

	async preview(choice: Choice, now: number): Promise<Preview> {
		const [counted, today] = await this.db.batch([
			this.db
				.prepare(
					`WITH ${CHOSEN}
				SELECT apps.id AS app, apps.name,
					(SELECT count(*) FROM sendable s
						WHERE s.app_id = apps.id AND NOT delivered) AS neverDelivered,
					(SELECT count(*) FROM sendable s
						WHERE s.app_id = apps.id AND delivered) AS deliveredBefore,
					count(c.event_id) FILTER (WHERE NOT held AND NOT on_its_way
						AND delivered AND NOT ?6) AS leftOutDelivered,
					count(c.event_id) FILTER (WHERE NOT held AND on_its_way)
						AS leftOutWaiting,
					count(c.event_id) FILTER (WHERE held) AS leftOutHeld
				FROM apps LEFT JOIN chosen c ON c.app_id = apps.id
				WHERE apps.sandbox_id = ?7 AND apps.removed_at IS NULL
					AND apps.id IN (SELECT value FROM json_each(?1))
				GROUP BY apps.id ORDER BY apps.name`,
				)
				.bind(...parameters(choice, this.sandboxId)),
			this.db
				.prepare(
					`SELECT kind, (${SENT_TODAY}) AS sent FROM sandboxes WHERE id = ?7`,
				)
				.bind(...Array(6).fill(null), this.sandboxId, startOfDay(now)),
		]);
		const results = (counted?.results ?? []) as Preview["apps"];
		const [use] = (today?.results ?? []) as { kind: string; sent: number }[];
		const left = Math.max(0, DEMO_LIMITS.sends - (use?.sent ?? 0));
		const most =
			use?.kind === "owner"
				? MAX_SENDS_PER_REPLAY
				: Math.min(MAX_SENDS_PER_REPLAY, left);
		const sends = results.map((r) => r.neverDelivered + r.deliveredBefore);
		const total = sends.reduce((sum, count) => sum + count, 0);
		return {
			total,
			most,
			tooMany: total > most,
			seconds: Math.ceil(Math.max(0, ...sends) / REPLAY_PER_SECOND),
			apps: results,
		};
	}

	/**
	 * Starts it if it still is what the preview said, and fixes the list from
	 * then on. Returns whether a replay with this ID exists now.
	 */
	async start(id: string, choice: Choice, expected: number, now: number) {
		if (expected < 1 || expected > MAX_SENDS_PER_REPLAY) return false;
		const results = await this.db.batch<{ id: string }>([
			this.db
				.prepare(
					`INSERT INTO replays (id, choice, created_at, sandbox_id)
					VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING`,
				)
				.bind(id, JSON.stringify(choice), now, this.sandboxId),
			// Asked twice? Then its events are queued already and none are left.
			this.db
				.prepare(
					`WITH ${CHOSEN}
					INSERT INTO replay_events (replay_id, app_id, event_id)
					SELECT ?9, app_id, event_id FROM sendable
					WHERE (SELECT count(*) FROM sendable) = ?10
						AND NOT EXISTS (SELECT 1 FROM replay_events WHERE replay_id = ?9)
						AND EXISTS (SELECT 1 FROM sandboxes WHERE id = ?7 AND (
							kind = 'owner' OR (${SENT_TODAY}) + ?10 <= ${DEMO_LIMITS.sends}))
					ORDER BY received_at, event_id`,
				)
				.bind(
					...parameters(choice, this.sandboxId),
					startOfDay(now),
					id,
					expected,
				),
			this.db
				.prepare(
					`DELETE FROM replays WHERE id = ?1 AND sandbox_id = ?2
						AND NOT EXISTS (SELECT 1 FROM replay_events WHERE replay_id = ?1)`,
				)
				.bind(id, this.sandboxId),
			this.db
				.prepare("SELECT id FROM replays WHERE id = ? AND sandbox_id = ?")
				.bind(id, this.sandboxId),
		]);
		return (results.at(-1)?.results.length ?? 0) > 0;
	}

	/** Events that were already started keep their retries. */
	async stop(id: string, now: number) {
		await this.db.batch([
			this.db
				.prepare(
					`UPDATE replays SET stopped_at = ?
					WHERE id = ? AND sandbox_id = ? AND stopped_at IS NULL`,
				)
				.bind(now, id, this.sandboxId),
			this.db
				.prepare(
					`UPDATE replay_events SET status = 'cancelled'
					WHERE replay_id = (SELECT id FROM replays WHERE id = ? AND sandbox_id = ?)
						AND status = 'queued'`,
				)
				.bind(id, this.sandboxId),
		]);
	}

	async progress(id: string): Promise<Progress | null> {
		const replay = await this.db
			.prepare("SELECT stopped_at FROM replays WHERE id = ? AND sandbox_id = ?")
			.bind(id, this.sandboxId)
			.first<{ stopped_at: number | null }>();
		if (!replay) return null;
		// From the attempts, so a later replay of the same event changes nothing here.
		const { results } = await this.db
			.prepare(
				`SELECT app_id AS app, count(*) AS total,
					sum(delivered) AS delivered,
					sum(status = 'started' AND NOT delivered AND NOT gave_up) AS trying,
					sum(status = 'started' AND NOT delivered AND gave_up) AS needsYou,
					sum(status = 'queued') AS queued,
					sum(status = 'cancelled') AS cancelled
				FROM (SELECT r.app_id, r.status,
						EXISTS (SELECT 1 FROM attempts a
							WHERE a.event_id = r.event_id AND a.app_id = r.app_id
								AND a.replay_id = r.replay_id
								AND a.http_status BETWEEN 200 AND 299) AS delivered,
						EXISTS (SELECT 1 FROM deliveries d
							WHERE d.event_id = r.event_id AND d.app_id = r.app_id
								AND (d.replay_id <> r.replay_id OR d.status = 'needs_you'))
							AS gave_up
					FROM replay_events r WHERE r.replay_id = ?)
				GROUP BY app_id ORDER BY app_id`,
			)
			.bind(id)
			.all<Progress["apps"][number]>();
		return { id, stopped: replay.stopped_at !== null, apps: results };
	}

	/** The latest outages, to choose one from. */
	async outages() {
		const { results } = await this.db
			.prepare(
				`SELECT o.id, apps.name AS app, o.kind, o.started_at, o.recovered_at,
					count(e.event_id) AS events,
					coalesce(sum(d.delivered_at IS NULL), 0) AS undelivered
				FROM outages o JOIN apps ON apps.id = o.app_id
				LEFT JOIN outage_events e ON e.outage_id = o.id
				LEFT JOIN deliveries d ON d.event_id = e.event_id AND d.app_id = o.app_id
				WHERE apps.sandbox_id = ?
				GROUP BY o.id ORDER BY o.started_at DESC LIMIT 20`,
			)
			.bind(this.sandboxId)
			.all<Outage>();
		return results;
	}
}
