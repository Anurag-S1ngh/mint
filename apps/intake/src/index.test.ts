import { describe, expect, test } from "bun:test";

import type { IntakeEnv } from "./env";
import app from "./index";
import { MAX_BODY_BYTES } from "./limits";

const brokenDb = {
	prepare() {
		throw new Error("D1 is down");
	},
} as unknown as D1Database;

const env = { DB: brokenDb, INTAKE_KEY: "right-key" } as IntakeEnv;

function send(path: string, body = "{}") {
	return app.request(path, { method: "POST", body }, env);
}

describe("intake", () => {
	test("returns an error, never 200, when the event can't be saved", async () => {
		const response = await send("/in/right-key/stripe");
		expect(response.status).toBe(503);
	});

	test("rejects a wrong key before touching the database", async () => {
		expect((await send("/in/wrong-key/stripe")).status).toBe(404);
		expect((await send("/check/wrong-key/test-app")).status).toBe(404);
	});

	test("rejects an event that is too large to store", async () => {
		const response = await send(
			"/in/right-key/stripe",
			"x".repeat(MAX_BODY_BYTES + 1),
		);
		expect(response.status).toBe(413);
	});
});
