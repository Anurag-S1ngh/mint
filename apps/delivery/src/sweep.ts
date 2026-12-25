/** Per run. Anything left over is picked up a minute later. */
const EVENTS_PER_SWEEP = 200;

const WITHOUT_DELIVERIES = `
	SELECT id FROM events
	WHERE verified_at IS NOT NULL AND deliveries_created_at IS NULL
	ORDER BY received_at LIMIT ${EVENTS_PER_SWEEP}`;

/**
 * Runs every minute and catches whatever was missed: verified events that have
 * no deliveries for the apps that chose their sender, and deliveries whose sender was never woken. Returns the apps
 * that have something due, or a problem to keep an eye on.
 */
export async function sweep(db: D1Database, now: number) {
	const results = await db.batch<{ id: string }>([
		db
			.prepare(
				`INSERT INTO deliveries (event_id, app_id, created_at, due_at)
				SELECT events.id, app_sources.app_id, ?1, ?1
				FROM events
				JOIN app_sources ON app_sources.source = events.source
					AND app_sources.chosen_at <= events.received_at
				WHERE events.id IN (${WITHOUT_DELIVERIES})
				ON CONFLICT DO NOTHING`,
			)
			.bind(now),
		db
			.prepare(
				`UPDATE events SET deliveries_created_at = ?1
				WHERE id IN (${WITHOUT_DELIVERIES})`,
			)
			.bind(now),
		db
			.prepare(
				// Each part has its own small index. Going through every app instead
				// would use up the free plan's daily reads once there are many demos.
				`SELECT id FROM apps WHERE failing_since IS NOT NULL
				UNION SELECT app_id FROM deliveries
					WHERE status = 'waiting' AND (due_at <= ?1 OR retried_early = 1)
				UNION SELECT app_id FROM replay_events WHERE status = 'queued'
				UNION SELECT app_id FROM outages WHERE settled_at IS NULL
				UNION SELECT app_id FROM alerts
					WHERE sent_at IS NULL AND skipped_at IS NULL`,
			)
			.bind(now),
	]);
	return results.at(-1)?.results.map((app) => app.id) ?? [];
}
