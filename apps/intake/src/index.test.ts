import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";

import type { IntakeEnv } from "./env";
import worker from "./index";
import { MAX_BODY_BYTES } from "./limits";

const brokenDb = {
	prepare() {
		throw new Error("D1 is down");
	},
} as unknown as D1Database;

function send(path: string, body: BodyInit = "{}", DB = brokenDb) {
	const env = { DB, INTAKE_KEY: "right-key" } as IntakeEnv;
	const request = new Request(`https://intake.test${path}`, {
		method: "POST",
		headers: { "stripe-signature": "t=1,v1=abc" },
		body,
	});
	return worker.fetch(request as Parameters<typeof worker.fetch>[0], env);
}

describe("intake", () => {
	test("returns an error, never 200, when the event can't be saved", async () => {
		const response = await send("/in/right-key/stripe");
		expect(response.status).toBe(503);
	});

	test("saves the exact bytes and headers into the real table", async () => {
		const sqlite = migratedDatabase();
		const body = new Uint8Array([0, 255, 13, 10, 123, 125]);
		const response = await send("/in/right-key/stripe", body, asD1(sqlite));

		expect(response.status).toBe(200);
		const { id } = (await response.json()) as { id: string };
		const row = sqlite.query("SELECT * FROM events").get() as {
			id: string;
			source: string;
			received_at: number;
			headers: string;
			body: Uint8Array;
		};
		expect(row.id).toBe(id);
		expect(row.source).toBe("stripe");
		expect(Math.abs(Date.now() - row.received_at)).toBeLessThan(5_000);
		expect(JSON.parse(row.headers)["stripe-signature"]).toBe("t=1,v1=abc");
		expect([...row.body]).toEqual([...body]);
	});

	test("rejects a wrong key before touching the database", async () => {
		expect((await send("/in/wrong-key/stripe")).status).toBe(404);
		expect((await send("/check/wrong-key/test-app")).status).toBe(404);
		expect((await send("/")).status).toBe(404);
	});

	test("rejects an event that is too large to store", async () => {
		const response = await send(
			"/in/right-key/stripe",
			"x".repeat(MAX_BODY_BYTES + 1),
		);
		expect(response.status).toBe(413);
	});
});

/** The real migrations, so the hand-written SQL can't drift from the schema. */
function migratedDatabase() {
	const sqlite = new Database(":memory:");
	const folder = `${import.meta.dir}/../../../packages/db/src/migrations`;
	for (const name of readdirSync(folder).sort()) {
		if (name.startsWith(".")) continue;
		sqlite.run(readFileSync(`${folder}/${name}/migration.sql`, "utf8"));
	}
	return sqlite;
}

function asD1(sqlite: Database) {
	return {
		prepare: (sql: string) => ({
			bind: (...values: unknown[]) => ({
				run: async () =>
					sqlite
						.query(sql)
						.run(
							...(values.map((value) =>
								value instanceof ArrayBuffer ? new Uint8Array(value) : value,
							) as string[]),
						),
			}),
		}),
	} as unknown as D1Database;
}
