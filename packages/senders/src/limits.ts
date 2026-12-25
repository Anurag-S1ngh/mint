/** The sandbox that was here before there were sandboxes. It has no daily limits. */
export const OWNER = "owner";

/** One demo sandbox, per day. */
export const DEMO_LIMITS = {
	events: 500,
	/** Replayed sends. One event to two apps counts as two. */
	sends: 500,
	bytes: 10_000_000,
};

/** Apps of their own that one demo can add, and codes it can send a day. */
export const OWN_APPS = 2;
export const CODES_PER_DAY = 10;

/** One replay. One event to two apps counts as two. */
export const MAX_SENDS_PER_REPLAY = 1000;

/** What we keep for an event besides its body: its deliveries, tries and indexes. */
const BYTES_PER_EVENT = 2000;

/** Kept free for the owner, failures and cleaning up: 20,000 of 100,000 a day. */
const DEMO_ROWS_PER_DAY = 80_000;
/** Database rows, measured with healthy apps. */
const ROWS_PER_EVENT = 5;
const ROWS_PER_EVENT_AND_APP = 7;
const ROWS_PER_SEND = 14;
/** The free database stops at 500 MB. */
const DEMO_BYTES = 300_000_000;

export const day = (now: number) => new Date(now).toISOString().slice(0, 10);

/** Midnight UTC, when Cloudflare's daily limits start again. */
export const startOfDay = (now: number) => Date.parse(day(now));

export const FULL_TODAY =
	"Mint's demo has used today's free database limit. It starts again at midnight UTC.";
export const FULL_STORAGE =
	"Mint's demo has no storage left. Older sandboxes have to be deleted first.";

/** Why no demo can take more right now, or null. An estimate, on the safe side. */
export async function whyFull(db: D1Database, now: number) {
	const row = await db
		.prepare(
			`SELECT
				(SELECT coalesce(sum(events * (${ROWS_PER_EVENT} + ${ROWS_PER_EVENT_AND_APP} *
						(SELECT count(*) FROM apps WHERE sandbox_id = usage.sandbox_id))), 0)
					FROM usage WHERE day = ?1) AS eventRows,
				(SELECT coalesce(sum(events), 0) FROM usage) AS everEvents,
				(SELECT coalesce(sum(bytes), 0) FROM usage) AS bytes,
				(SELECT count(*) FROM replays r
					JOIN replay_events e ON e.replay_id = r.id
					WHERE r.created_at >= ?2 AND r.sandbox_id <> '${OWNER}') AS sends`,
		)
		.bind(day(now), startOfDay(now))
		.first<{
			eventRows: number;
			everEvents: number;
			bytes: number;
			sends: number;
		}>();
	const { eventRows = 0, everEvents = 0, bytes = 0, sends = 0 } = row ?? {};
	const rows = eventRows + sends * ROWS_PER_SEND;
	if (rows >= DEMO_ROWS_PER_DAY) return FULL_TODAY;
	return bytes + everEvents * BYTES_PER_EVENT >= DEMO_BYTES
		? FULL_STORAGE
		: null;
}
