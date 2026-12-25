import { OWNER } from "@mint/senders/limits";

import type { IntakeEnv } from "./env";

// For the check scripts. Only the owner's sandbox, and only with its key.

/** Lists what was really stored for one test run, with a hash of each body. */
export async function readSaved(env: IntakeEnv, run: string) {
	const { results } = await env.DB.prepare(
		`SELECT id, verified_at IS NOT NULL AS verified, held_reason, duplicates,
			typeof(body) AS stored_as, body
		FROM events WHERE source = 'stripe' AND event_id GLOB ?`,
	)
		.bind(`evt_${run}_*`)
		.all<{
			id: string;
			verified: number;
			held_reason: string | null;
			duplicates: number;
			stored_as: "text" | "blob";
			body: string | number[];
		}>();

	const saved = await Promise.all(
		results.map(async ({ body, ...row }) => ({
			...row,
			sha256: Buffer.from(
				await crypto.subtle.digest(
					"SHA-256",
					typeof body === "string" ? Buffer.from(body) : new Uint8Array(body),
				),
			).toString("hex"),
		})),
	);
	return Response.json({ saved });
}

/** Our test apps and the sender each one chose. */
const TEST_APPS = new Map([
	["steady", "stripe"],
	["switchable", "stripe"],
	["shopify-only", "shopify"],
]);

/** Creates one of our test apps, or makes it succeed, fail or reply slowly. */
export async function setTestApp(env: IntakeEnv, id: string, mode: string) {
	const source = TEST_APPS.get(id);
	if (!source) {
		return Response.json({ error: "Unknown test app." }, { status: 404 });
	}
	if (!["ok", "fail", "slow"].includes(mode)) {
		return Response.json({ error: "Unknown mode." }, { status: 400 });
	}
	const url = `${env.TEST_APP_URL.replace(/\/$/, "")}/app/${id}`;
	const secret = `whsec_${crypto.randomUUID().replaceAll("-", "")}`;
	// The database clock decides when it was added, so no event can slip between.
	await env.DB.batch([
		env.DB.prepare(
			`INSERT INTO apps
				(id, sandbox_id, name, url, secret, test_mode, test_mode_at, added_at)
			VALUES (?1, '${OWNER}', ?1, ?2, ?3, ?4, unixepoch() * 1000,
				CAST(unixepoch('subsec') * 1000 AS INTEGER))
			ON CONFLICT (id) DO UPDATE SET test_mode = excluded.test_mode,
				test_mode_at = excluded.test_mode_at`,
		).bind(id, url, secret, mode),
		env.DB.prepare(
			`INSERT INTO app_sources (source, app_id, chosen_at)
			VALUES (?, ?, CAST(unixepoch('subsec') * 1000 AS INTEGER))
			ON CONFLICT DO NOTHING`,
		).bind(source, id),
	]);
	return Response.json({ id, mode });
}

/** How one test run's deliveries are going, per app. */
export async function readDeliveries(env: IntakeEnv, run: string) {
	const { results } = await env.DB.prepare(
		`SELECT apps.id AS app, apps.paused_at IS NOT NULL AS paused, status,
			count(*) AS deliveries, sum(attempts) AS attempts,
			max(delivered_at - deliveries.created_at) AS slowest_ms,
			max(delivered_at) AS last_delivered_at,
			sum((SELECT count(*) FROM attempts
				WHERE attempts.event_id = events.id AND attempts.app_id = apps.id
					AND http_status = 200 AND reply LIKE '%' || events.id || '%')) AS confirmed
		FROM events
		JOIN deliveries ON deliveries.event_id = events.id
		JOIN apps ON apps.id = deliveries.app_id
		WHERE events.source = 'stripe' AND events.verified_at IS NOT NULL
			AND events.event_id >= ?1 AND events.event_id < ?2
		GROUP BY apps.id, status`,
	)
		// A range instead of a pattern, because only that uses the index: the
		// scripts ask every second. "`" comes right after "_".
		.bind(`evt_${run}_`, `evt_${run}\``)
		.all();
	return Response.json({ apps: results });
}
