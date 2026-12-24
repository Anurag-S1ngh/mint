import { reachTestApp, readSaved } from "./checks";
import type { IntakeEnv } from "./env";
import { MAX_BODY_BYTES } from "./limits";

// Plain Worker code and SQL on purpose: a framework and an ORM add startup
// work, and the free plan allows only 10 ms of CPU per request.
// The table is defined in packages/db/src/schema/events.ts.
const SAVE_EVENT =
	"INSERT INTO events (id, source, received_at, headers, body) VALUES (?, ?, ?, ?, ?)";

export default {
	async fetch(request, env) {
		const [, area, key, name, source] = new URL(request.url).pathname.split(
			"/",
		);
		if (key !== env.INTAKE_KEY) return notFound();

		if (request.method === "POST" && area === "in" && name && !source) {
			return saveEvent(request, env, name);
		}
		if (request.method === "GET" && area === "check") {
			if (name === "test-app") return reachTestApp(env);
			if (name === "saved" && source) return readSaved(env, source);
		}
		return notFound();
	},
} satisfies ExportedHandler<IntakeEnv>;

async function saveEvent(request: Request, env: IntakeEnv, source: string) {
	const body = await request.arrayBuffer();
	if (body.byteLength > MAX_BODY_BYTES) {
		return Response.json(
			{ error: "Event is larger than 1 MB. Not saved." },
			{ status: 413 },
		);
	}

	const id = crypto.randomUUID();
	const headers = JSON.stringify(Object.fromEntries(request.headers));
	try {
		await env.DB.prepare(SAVE_EVENT)
			.bind(id, source, Date.now(), headers, body)
			.run();
	} catch (error) {
		// Never answer 200 for an event we don't have: an error makes the sender retry.
		console.error("Could not save event", error);
		return Response.json(
			{ error: "Not saved. Send it again." },
			{ status: 503 },
		);
	}

	return Response.json({ id });
}

function notFound() {
	return Response.json({ error: "Unknown address." }, { status: 404 });
}
