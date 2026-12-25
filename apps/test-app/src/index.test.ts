import { expect, test } from "bun:test";
import { asD1, migratedDatabase } from "@mint/db/test/fake-d1";

import app from "./index";

test("the very next event follows the switch", async () => {
	const sqlite = migratedDatabase();
	sqlite.run(
		"INSERT INTO apps (id, name, url, secret, added_at) VALUES ('a', '', '', '', 1)",
	);
	const send = async (id = "a") => {
		const reply = await app.request(
			`/app/${id}`,
			{ method: "POST", headers: { "x-mint-event-id": "e1" } },
			{ DB: asD1(sqlite) },
		);
		return reply.status;
	};
	// A real app is not ours to answer for.
	expect(await send()).toBe(404);
	for (const [mode, status] of [
		["ok", 200],
		["fail", 500],
		["ok", 200],
	] as const) {
		sqlite.run("UPDATE apps SET test_mode = ?", [mode]);
		expect(await send()).toBe(status);
	}
	expect(await send("nobody")).toBe(404);
});
