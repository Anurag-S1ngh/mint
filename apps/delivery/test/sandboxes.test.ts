import { expect, test } from "bun:test";
import { asD1, migratedDatabase } from "@mint/db/test/fake-d1";

import { loadSecret } from "@mint/senders/secret";

import { findChannel } from "../src/channel";
import {
	cleanUp,
	KEEP_UNUSED,
	RESET_SWITCHES,
	resetSwitches,
} from "../src/unused";

const NOW = Date.UTC(2026, 11, 25, 12);
const DAY = 86_400_000;
const OWNERS = "https://discord.com/api/webhooks/owner";

/** Sandboxes with two apps, a sender and something in every table. */
function world(ids: string[], events = 2) {
	const sqlite = migratedDatabase();
	const run = (sql: string, ...values: (string | number)[]) =>
		void sqlite.run(sql, values);
	for (const id of ids) {
		run(
			`INSERT INTO sandboxes (id, kind, created_at, last_used_at, network)
			VALUES (?, 'demo', 1, 1, 'x')`,
			id,
		);
		run("INSERT INTO sandbox_keys VALUES (?, ?, 'device', 1)", `key-${id}`, id);
		run("INSERT INTO usage VALUES (?, '2026-11-01', 1, 1)", id);
		run(
			"INSERT INTO senders (source, sandbox_id) VALUES (?, ?)",
			`from-${id}`,
			id,
		);
		run(
			`INSERT INTO sender_alerts
				(id, source, kind, since, text, created_at, next_try_at)
			VALUES (?, ?, 'held', 1, '', 1, 1)`,
			`sa-${id}`,
			`from-${id}`,
		);
		run(
			`INSERT INTO apps (id, sandbox_id, name, url, secret, added_at, test_mode,
				test_mode_at) VALUES (?, ?, 'App', '', '', 1, 'fail', 1)`,
			`app-${id}`,
			id,
		);
		run("INSERT INTO app_sources VALUES (?, ?, 1)", `from-${id}`, `app-${id}`);
		run(
			"INSERT INTO outages (id, app_id, kind, started_at) VALUES (?, ?, 'app_down', 1)",
			`out-${id}`,
			`app-${id}`,
		);
		run(
			`INSERT INTO alerts (id, outage_id, app_id, kind, text, created_at,
				next_try_at) VALUES (?, ?, ?, 'failing', '', 1, 1)`,
			`al-${id}`,
			`out-${id}`,
			`app-${id}`,
		);
		run(
			"INSERT INTO replays (id, sandbox_id, choice, created_at) VALUES (?, ?, '{}', 1)",
			`re-${id}`,
			id,
		);
		for (let i = 0; i < events; i++) {
			const event = `ev-${id}-${i}`;
			run(
				`INSERT INTO events (id, source, received_at, headers, body)
				VALUES (?, ?, 1, '{}', '')`,
				event,
				`from-${id}`,
			);
			run(
				"INSERT INTO deliveries (event_id, app_id, created_at, due_at) VALUES (?, ?, 1, 1)",
				event,
				`app-${id}`,
			);
			run(
				"INSERT INTO attempts (event_id, app_id, number, started_at) VALUES (?, ?, 1, 1)",
				event,
				`app-${id}`,
			);
			run("INSERT INTO outage_events VALUES (?, ?)", `out-${id}`, event);
			run(
				"INSERT INTO replay_events (replay_id, app_id, event_id) VALUES (?, ?, ?)",
				`re-${id}`,
				`app-${id}`,
				event,
			);
		}
	}
	const tables = sqlite
		.query("SELECT name FROM sqlite_master WHERE type = 'table'")
		.all() as { name: string }[];
	return {
		sqlite,
		db: asD1(sqlite),
		run,
		/** Every row that mentions this sandbox. */
		traces: (id: string) =>
			tables.flatMap(({ name }) =>
				sqlite
					.query(`SELECT * FROM "${name}"`)
					.all()
					.map((row) => JSON.stringify(row))
					.filter((row) => row.includes(id)),
			),
	};
}

test("deletes every trace of a demo unused for 30 days, and nothing else", async () => {
	const { db, run, traces } = world(["old", "opened", "receiving"]);
	const almost = NOW - KEEP_UNUSED + 1;
	run("UPDATE sandboxes SET last_used_at = ? WHERE id = 'opened'", almost);
	const recently = new Date(almost).toISOString().slice(0, 10);
	run("INSERT INTO usage VALUES ('receiving', ?, 1, 1)", recently);
	run("UPDATE sandboxes SET last_used_at = 1 WHERE id = 'owner'");
	const kept = () => [traces("receiving"), traces("owner")];
	const before = kept();

	await cleanUp(db, NOW);

	expect(traces("old")).toEqual([]);
	expect(traces("opened").length).toBeGreaterThan(10);
	// Only the hash of where it was made from goes, a day after it was made.
	expect(kept()).toEqual(
		before.map((rows) => rows.map((row) => row.replace('"x"', "null"))),
	);
});

test("closes at once and deletes a little an hour", async () => {
	const { db, sqlite } = world(["old"], 120);
	const count = (table: string) =>
		(sqlite.query(`SELECT count(*) AS n FROM ${table}`).get() as { n: number })
			.n;
	const seen: number[] = [];
	for (let hour = 0; hour < 3; hour++) {
		await cleanUp(db, NOW + hour * 3_600_000);
		expect(count("sandbox_keys")).toBe(0);
		seen.push(count("events"));
	}
	expect(seen).toEqual([70, 20, 0]);
	expect(count("sandboxes")).toBe(1);
});

test("a forgotten switch goes back to succeed, but never the owner's", async () => {
	const { db, sqlite, run } = world(["a", "b"]);
	run("UPDATE apps SET test_mode_at = ? WHERE id = 'app-a'", NOW - 60_000);
	run("UPDATE apps SET sandbox_id = 'owner' WHERE id = 'app-b'");
	const modes = () =>
		sqlite.query("SELECT test_mode FROM apps ORDER BY id").values().flat();
	await resetSwitches(db, NOW);
	expect(modes()).toEqual(["fail", "fail"]);
	await resetSwitches(db, NOW + DAY);
	expect(modes()).toEqual(["ok", "fail"]);
});

test("a sender without a secret never gets the owner's", async () => {
	const { db } = world(["a"]);
	expect((await loadSecret(db, "from-a", "whsec_owner")).secret).toBe("");
	expect((await loadSecret(db, "stripe", "whsec_owner")).secret).toBe(
		"whsec_owner",
	);
});

test("a demo's alerts never reach the owner's channel", async () => {
	const { db, run } = world(["a", "b"]);
	const mine = "https://hooks.slack.com/services/a";
	run("UPDATE sandboxes SET alert_url = ? WHERE id = 'a'", mine);
	const find = (about: Parameters<typeof findChannel>[1]) =>
		findChannel(db, about, OWNERS).then((channel) => channel?.url ?? null);
	expect(await find({ app: "app-a" })).toBe(mine);
	expect(await find({ source: "from-a" })).toBe(mine);
	expect(await find({ app: "app-b" })).toBeNull();
	expect(await find({ source: "from-b" })).toBeNull();
	expect(await find({ app: "nobody" })).toBeNull();
	run("UPDATE apps SET sandbox_id = NULL WHERE id = 'app-b'");
	expect(await find({ app: "app-b" })).toBeNull();
	expect(await find({ source: "stripe" })).toBe(OWNERS);
});

test("the one-minute checks only read what needs work", () => {
	const { sqlite } = world([]);
	const plan = (sql: string) =>
		sqlite
			.query(`EXPLAIN QUERY PLAN ${sql}`)
			.all()
			.map((step) => (step as { detail: string }).detail);
	for (const sql of [
		"SELECT id FROM apps WHERE failing_since IS NOT NULL",
		"SELECT app_id FROM replay_events WHERE status = 'queued'",
		"SELECT app_id FROM outages WHERE settled_at IS NULL",
		"SELECT app_id FROM alerts WHERE sent_at IS NULL AND skipped_at IS NULL",
		"SELECT app_id FROM deliveries WHERE status = 'waiting' AND (due_at <= 1 OR retried_early = 1)",
		"SELECT source FROM senders WHERE held_count > 0",
		"SELECT source FROM sender_alerts WHERE sent_at IS NULL AND skipped_at IS NULL",
		RESET_SWITCHES,
	]) {
		expect(plan(sql)[0]).toMatch(/INDEX (?!apps_by_sandbox)/);
	}
});
