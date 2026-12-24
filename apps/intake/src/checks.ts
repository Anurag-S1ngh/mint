import { createDb } from "@mint/db";
import { events } from "@mint/db/schema/events";
import { eq } from "drizzle-orm";
import { Hono } from "hono";

import type { IntakeEnv } from "./env";

/**
 * Temporary: answers the questions the Cloudflare docs leave open.
 * Remove once delivery is built.
 */
export const checks = new Hono<{ Bindings: IntakeEnv }>();

/** Calls the test app over its public address and over the internal link. */
checks.get("/:key/test-app", async (c) => {
	const url = `${c.env.TEST_APP_URL.replace(/\/$/, "")}/ok`;
	const [publicAddress, serviceBinding] = await Promise.all([
		call((init) => fetch(url, init)),
		call((init) => c.env.TEST_APP.fetch(url, init)),
	]);
	return c.json({ url, publicAddress, serviceBinding });
});

/** Lists what was really stored for one source, with a hash of each body. */
checks.get("/:key/saved/:source", async (c) => {
	const rows = await createDb(c.env)
		.select({ id: events.id, body: events.body })
		.from(events)
		.where(eq(events.source, c.req.param("source")));

	const saved = await Promise.all(
		rows.map(async ({ id, body }) => ({
			id,
			sha256: Buffer.from(
				await crypto.subtle.digest("SHA-256", new Uint8Array(body)),
			).toString("hex"),
		})),
	);
	return c.json({ saved });
});

async function call(send: (init: RequestInit) => Promise<Response>) {
	const sentId = crypto.randomUUID();
	try {
		const response = await send({
			method: "POST",
			headers: { "x-mint-event-id": sentId },
			body: "{}",
			signal: AbortSignal.timeout(10_000),
		});
		const reply = await response.text();
		// The test app repeats the ID, which proves our request is the one it got.
		return {
			reached: response.ok && reply.includes(sentId),
			status: response.status,
			reply: reply.slice(0, 300),
		};
	} catch (error) {
		return { reached: false, error: String(error) };
	}
}
