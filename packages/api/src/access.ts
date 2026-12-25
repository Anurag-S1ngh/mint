import { day, whyFull } from "@mint/senders/limits";
import { ORPCError } from "@orpc/server";

import { hash, newKey } from "./keys";

const HOUR = 3_600_000;

/** New demos a day, so that a script can't use up the database. */
export const NEW_DEMOS = { inTotal: 200, perNetwork: 20 };

/** The only way in: which sandbox this key opens, or null. */
export async function findSandbox(
	db: D1Database,
	key: string | null,
	kind: "device" | "link",
	now: number,
) {
	if (!key) return null;
	const row = await db
		.prepare(
			`SELECT b.id, b.last_used_at FROM sandbox_keys k
			JOIN sandboxes b ON b.id = k.sandbox_id
			WHERE k.hash = ? AND k.kind = ? AND b.closed_at IS NULL`,
		)
		.bind(await hash(key), kind)
		.first<{ id: string; last_used_at: number }>();
	if (!row) return null;
	// Once an hour is enough to know it is still in use.
	if (row.last_used_at < now - HOUR) {
		await db
			.prepare("UPDATE sandboxes SET last_used_at = ? WHERE id = ?")
			.bind(now, row.id)
			.run();
	}
	return row.id;
}

/** Makes a demo with its own Stripe address and two test apps. Returns its key. */
export async function createDemo(
	db: D1Database,
	testAppUrl: string,
	network: string | null,
	now: number,
) {
	const full = await whyFull(db, now);
	if (full) throw new ORPCError("SERVICE_UNAVAILABLE", { message: full });

	const id = crypto.randomUUID();
	const sources = { stripe: `stripe_${id}`, test: `test_${id}` };
	const key = newKey();
	// The day is in it, so the same network can't be followed from day to day.
	const networkHash = network ? await hash(`${day(now)} ${network}`) : null;
	const [made] = await db.batch<{ id: string }>([
		db
			.prepare(
				`INSERT INTO sandboxes (id, kind, created_at, last_used_at, network)
				SELECT ?1, 'demo', ?2, ?2, ?3 WHERE
					(SELECT count(*) FROM sandboxes WHERE created_at > ?4)
						< ${NEW_DEMOS.inTotal}
					AND (SELECT count(*) FROM sandboxes
						WHERE created_at > ?4 AND network = ?3) < ${NEW_DEMOS.perNetwork}
				RETURNING id`,
			)
			.bind(id, now, networkHash, now - 24 * HOUR),
		// Without the row above, nothing below has a sandbox to belong to.
		db
			.prepare(
				`INSERT INTO sandbox_keys (hash, sandbox_id, kind, created_at)
				SELECT ?2, id, 'device', ?3 FROM sandboxes WHERE id = ?1`,
			)
			.bind(id, await hash(key), now),
		db
			.prepare(
				`INSERT INTO senders (source, sandbox_id, kind, address_key, secret)
				SELECT value ->> 0, sandboxes.id, value ->> 1, value ->> 2, value ->> 3
				FROM sandboxes, json_each(?2) WHERE sandboxes.id = ?1`,
			)
			.bind(
				id,
				JSON.stringify([
					[sources.stripe, "stripe", newKey(), newSecret()],
					[sources.test, "test", newKey(), null],
				]),
			),
		...["Orders", "Stock"].flatMap((name) => {
			const appId = crypto.randomUUID();
			return [
				db
					.prepare(
						`INSERT INTO apps
							(id, sandbox_id, name, url, secret, added_at, test_mode, test_mode_at)
						SELECT ?2, id, ?3, ?4, ?5, ?6, 'ok', ?6 FROM sandboxes WHERE id = ?1`,
					)
					.bind(
						id,
						appId,
						name,
						`${testAppUrl}/app/${appId}`,
						newSecret(),
						now,
					),
				// From the start, so no clock difference can lose the first event.
				db
					.prepare(
						`INSERT INTO app_sources (source, app_id, chosen_at)
						SELECT value, ?3, 0 FROM sandboxes, json_each(?2)
						WHERE sandboxes.id = ?1`,
					)
					.bind(id, JSON.stringify(Object.values(sources)), appId),
			];
		}),
	]);
	if (!made?.results.length) {
		throw new ORPCError("TOO_MANY_REQUESTS", {
			message: "Too many demos were started today. Try again tomorrow.",
		});
	}
	return key;
}

/** Lets one more browser in. */
export async function addDevice(
	db: D1Database,
	sandboxId: string,
	now: number,
) {
	const key = newKey();
	await db
		.prepare(
			`INSERT INTO sandbox_keys (hash, sandbox_id, kind, created_at)
			VALUES (?, ?, 'device', ?)`,
		)
		.bind(await hash(key), sandboxId, now)
		.run();
	return key;
}

/** Makes the private link. The one before it stops working. */
export async function replaceLink(
	db: D1Database,
	sandboxId: string,
	now: number,
) {
	const key = newKey();
	await db.batch([
		db
			.prepare(
				"DELETE FROM sandbox_keys WHERE sandbox_id = ? AND kind = 'link'",
			)
			.bind(sandboxId),
		db
			.prepare(
				`INSERT INTO sandbox_keys (hash, sandbox_id, kind, created_at)
				VALUES (?, ?, 'link', ?)`,
			)
			.bind(await hash(key), sandboxId, now),
	]);
	return key;
}

function newSecret() {
	return `whsec_${newKey()}`;
}
