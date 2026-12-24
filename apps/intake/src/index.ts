import { createDb } from "@mint/db";
import { events } from "@mint/db/schema/events";
import { Hono } from "hono";

import { checks } from "./checks";
import type { IntakeEnv } from "./env";
import { MAX_BODY_BYTES } from "./limits";

const app = new Hono<{ Bindings: IntakeEnv }>();

app.use("/:area/:key/*", async (c, next) => {
	if (c.req.param("key") !== c.env.INTAKE_KEY) {
		return c.json({ error: "Unknown address." }, 404);
	}
	await next();
});

app.post("/in/:key/:source", async (c) => {
	const body = await c.req.arrayBuffer();
	if (body.byteLength > MAX_BODY_BYTES) {
		return c.json({ error: "Event is larger than 1 MB. Not saved." }, 413);
	}

	const id = crypto.randomUUID();
	try {
		await createDb(c.env)
			.insert(events)
			.values({
				id,
				source: c.req.param("source"),
				receivedAt: new Date(),
				headers: Object.fromEntries(c.req.raw.headers),
				body: Buffer.from(body),
			});
	} catch (error) {
		// Never answer 200 for an event we don't have: an error makes the sender retry.
		console.error("Could not save event", error);
		return c.json({ error: "Not saved. Send it again." }, 503);
	}

	return c.json({ id });
});

app.route("/check", checks);

export default app;
