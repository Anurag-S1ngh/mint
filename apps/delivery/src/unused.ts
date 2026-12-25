const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** A demo nobody opened and that got no events for this long is deleted. */
export const KEEP_UNUSED = 30 * DAY;

/**
 * A forgotten failing test app is tried every minute, and each try costs about 7
 * of the free plan's 100,000 daily rows. Long enough to see the one-hour alert.
 */
export const RESET_SWITCH_AFTER = 2 * HOUR;

/**
 * Deleting an event writes about 7 rows, so this keeps cleaning up to about
 * 8,000 of them a day.
 */
const EVENTS_PER_HOUR = 50;
const SANDBOXES_PER_HOUR = 10;

// The "+" makes SQLite start from the few apps that were switched. Otherwise it
// goes through every demo, every minute.
export const RESET_SWITCHES = `
	UPDATE apps SET test_mode = 'ok', test_mode_at = ?1
	WHERE test_mode <> 'ok' AND test_mode_at <= ?2
		AND +sandbox_id IN (SELECT id FROM sandboxes WHERE kind = 'demo')`;

/** Sets demos' forgotten test apps back to "succeed". */
export async function resetSwitches(db: D1Database, now: number) {
	await db
		.prepare(RESET_SWITCHES)
		.bind(now, now - RESET_SWITCH_AFTER)
		.run();
}

/** Once an hour: closes unused demos and deletes a little of the closed ones. */
export async function cleanUp(db: D1Database, now: number) {
	const cutoff = now - KEEP_UNUSED;
	const [, , , closed] = await db.batch<{ id: string }>([
		db
			.prepare(
				"UPDATE sandboxes SET network = NULL WHERE network IS NOT NULL AND created_at <= ?",
			)
			.bind(now - DAY),
		db
			.prepare(
				`UPDATE sandboxes SET closed_at = ?1
				WHERE kind = 'demo' AND closed_at IS NULL AND last_used_at <= ?2
					AND NOT EXISTS (SELECT 1 FROM usage
						WHERE sandbox_id = sandboxes.id AND day >= ?3)`,
			)
			.bind(now, cutoff, new Date(cutoff).toISOString().slice(0, 10)),
		db.prepare(
			`DELETE FROM sandbox_keys WHERE sandbox_id IN
				(SELECT id FROM sandboxes WHERE closed_at IS NOT NULL)`,
		),
		db.prepare(
			`SELECT id FROM sandboxes WHERE kind = 'demo' AND closed_at IS NOT NULL
			ORDER BY closed_at LIMIT ${SANDBOXES_PER_HOUR}`,
		),
	]);
	let left = EVENTS_PER_HOUR;
	for (const { id } of closed?.results ?? []) {
		left -= await deleteSome(db, id, left);
		if (left <= 0) return;
	}
}

/** Returns how many events it deleted. The sandbox goes after its last one. */
async function deleteSome(db: D1Database, id: string, most: number) {
	const senders = "SELECT source FROM senders WHERE sandbox_id = ?1";
	const { results } = await db
		.prepare(
			`SELECT id FROM events WHERE source IN (${senders})
			LIMIT ?2`,
		)
		.bind(id, most)
		.all<{ id: string }>();
	if (results.length > 0) {
		const ids = JSON.stringify(results.map((event) => event.id));
		const events = "(SELECT value FROM json_each(?))";
		await db.batch(
			[
				`DELETE FROM outage_events WHERE event_id IN ${events}`,
				`DELETE FROM replay_events WHERE event_id IN ${events}`,
				`DELETE FROM attempts WHERE event_id IN ${events}`,
				`DELETE FROM deliveries WHERE event_id IN ${events}`,
				`DELETE FROM events WHERE id IN ${events}`,
			].map((sql) => db.prepare(sql).bind(ids)),
		);
		if (results.length === most) return most;
	}
	const apps = "SELECT id FROM apps WHERE sandbox_id = ?1";
	await db.batch(
		[
			`DELETE FROM alerts WHERE app_id IN (${apps})`,
			`DELETE FROM outages WHERE app_id IN (${apps})`,
			"DELETE FROM replays WHERE sandbox_id = ?1",
			`DELETE FROM app_sources WHERE app_id IN (${apps})`,
			`DELETE FROM sender_alerts WHERE source IN (${senders})`,
			"DELETE FROM new_apps WHERE sandbox_id = ?1",
			"DELETE FROM senders WHERE sandbox_id = ?1",
			"DELETE FROM apps WHERE sandbox_id = ?1",
			"DELETE FROM usage WHERE sandbox_id = ?1",
			"DELETE FROM sandboxes WHERE id = ?1 AND kind = 'demo'",
		].map((sql) => db.prepare(sql).bind(id)),
	);
	return results.length;
}
