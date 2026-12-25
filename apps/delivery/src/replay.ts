import { REPLAY_PER_SECOND } from "./timing";

/** One event to two apps counts as two. */
export const MAX_SENDS_PER_REPLAY = 1000;

/** What a person chose to send again. */
export type Choice = {
	/** Our IDs or the sender's. */
	events?: string[];
	outage?: string;
	/** Arrival time in milliseconds, `to` not included. */
	from?: number;
	to?: number;
	apps: string[];
	/** Events picked one by one are always sent. */
	includeDelivered?: boolean;
};

export type Preview = {
	/** How many sends it would be. */
	total: number;
	tooMany: boolean;
	/** At the pace we send, if the apps keep up. */
	seconds: number;
	apps: {
		app: string;
		name: string;
		neverDelivered: number;
		deliveredBefore: number;
		/** Delivered before, and not sent again unless that is chosen. */
		leftOutDelivered: number;
		/** Already on their way. */
		leftOutWaiting: number;
		/** Not proven to come from the sender. */
		leftOutHeld: number;
	}[];
};

export type Progress = {
	id: string;
	stopped: boolean;
	apps: {
		app: string;
		total: number;
		delivered: number;
		/** Sent, but no success yet. We keep trying. */
		trying: number;
		/** Tried for 24 hours. */
		needsYou: number;
		queued: number;
		cancelled: number;
	}[];
};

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

/** Every chosen event with every chosen app, and how that delivery is doing. */
const CHOSEN = `
	chosen AS (
		SELECT e.id AS event_id, a.id AS app_id, e.received_at,
			e.verified_at IS NULL AS held,
			coalesce(d.status = 'waiting', 0) OR (a.id, e.id) IN (
				SELECT app_id, event_id FROM replay_events WHERE status = 'queued'
					AND app_id IN (SELECT value FROM json_each(?1))) AS on_its_way,
			d.delivered_at IS NOT NULL AS delivered
		FROM events e
		JOIN apps a ON a.id IN (SELECT value FROM json_each(?1))
		LEFT JOIN deliveries d ON d.event_id = e.id AND d.app_id = a.id
		WHERE e.duplicate_of IS NULL AND e.id IN (
			SELECT value FROM json_each(?2)
			UNION SELECT id FROM events WHERE source IN (SELECT source FROM senders)
				AND event_id IN (SELECT value FROM json_each(?2))
				AND verified_at IS NOT NULL
			UNION SELECT event_id FROM outage_events WHERE outage_id = ?3
			UNION SELECT id FROM events WHERE received_at >= ?4 AND received_at < ?5)
	),
	sendable AS (
		SELECT * FROM chosen
		WHERE NOT held AND NOT on_its_way AND (?6 OR NOT delivered))`;

const parameters = (choice: Choice) => [
	JSON.stringify(choice.apps),
	JSON.stringify(choice.events ?? []),
	choice.outage ?? null,
	choice.from ?? null,
	choice.to ?? null,
	choice.includeDelivered || choice.events ? 1 : 0,
];

/** Sending events again because a person asked for it. */
export class Replays {
	constructor(private db: D1Database) {}

	async preview(choice: Choice): Promise<Preview> {
		const { results } = await this.db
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
				WHERE apps.id IN (SELECT value FROM json_each(?1))
				GROUP BY apps.id ORDER BY apps.name`,
			)
			.bind(...parameters(choice))
			.all<Preview["apps"][number]>();
		const sends = results.map((r) => r.neverDelivered + r.deliveredBefore);
		const total = sends.reduce((sum, count) => sum + count, 0);
		return {
			total,
			tooMany: total > MAX_SENDS_PER_REPLAY,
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
					`INSERT INTO replays (id, choice, created_at) VALUES (?, ?, ?)
					ON CONFLICT DO NOTHING`,
				)
				.bind(id, JSON.stringify(choice), now),
			// Asked twice? Then its events are queued already and none are left.
			this.db
				.prepare(
					`WITH ${CHOSEN}
					INSERT INTO replay_events (replay_id, app_id, event_id)
					SELECT ?7, app_id, event_id FROM sendable
					WHERE (SELECT count(*) FROM sendable) = ?8
						AND NOT EXISTS (SELECT 1 FROM replay_events WHERE replay_id = ?7)
					ORDER BY received_at, event_id`,
				)
				.bind(...parameters(choice), id, expected),
			this.db
				.prepare(
					`DELETE FROM replays WHERE id = ?1
						AND NOT EXISTS (SELECT 1 FROM replay_events WHERE replay_id = ?1)`,
				)
				.bind(id),
			this.db.prepare("SELECT id FROM replays WHERE id = ?").bind(id),
		]);
		return (results.at(-1)?.results.length ?? 0) > 0;
	}

	/** Events that were already started keep their retries. */
	async stop(id: string, now: number) {
		await this.db.batch([
			this.db
				.prepare(
					"UPDATE replays SET stopped_at = ? WHERE id = ? AND stopped_at IS NULL",
				)
				.bind(now, id),
			this.db
				.prepare(
					`UPDATE replay_events SET status = 'cancelled'
					WHERE replay_id = ? AND status = 'queued'`,
				)
				.bind(id),
		]);
	}

	async progress(id: string): Promise<Progress | null> {
		const replay = await this.db
			.prepare("SELECT stopped_at FROM replays WHERE id = ?")
			.bind(id)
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
				GROUP BY o.id ORDER BY o.started_at DESC LIMIT 20`,
			)
			.all();
		return results;
	}
}
