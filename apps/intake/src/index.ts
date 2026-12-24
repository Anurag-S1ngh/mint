import { exactText } from "./body";
import { reachTestApp, readSaved } from "./checks";
import type { IntakeEnv } from "./env";
import { MAX_BODY_BYTES } from "./limits";
import { checkStripeEvent } from "./stripe";

// Plain Worker code and SQL on purpose: a framework and an ORM add startup
// work, and the free plan allows only 10 ms of CPU per request.
// The table is defined in packages/db/src/schema/events.ts.
// The database decides what is a duplicate, so two copies arriving at the same
// moment can't both count. Held events are outside the unique index.
const SAVE_EVENT = `
	INSERT INTO events
		(id, source, event_id, received_at, verified_at, held_reason, headers, body)
	VALUES (?, 'stripe', ?, ?, ?, ?, ?, ?)
	ON CONFLICT (source, event_id) WHERE verified_at IS NOT NULL
	DO UPDATE SET duplicates = duplicates + 1
	RETURNING id`;

export default {
	async fetch(request, env) {
		const [, area, key, name, run] = new URL(request.url).pathname.split("/");
		if (key !== env.INTAKE_KEY) return notFound();

		if (request.method === "POST" && area === "in" && name === "stripe") {
			return saveStripeEvent(request, env);
		}
		if (request.method === "GET" && area === "check") {
			if (name === "test-app") return reachTestApp(env);
			if (name === "saved" && run) return readSaved(env, run);
		}
		return notFound();
	},
} satisfies ExportedHandler<IntakeEnv>;

async function saveStripeEvent(request: Request, env: IntakeEnv) {
	const body = await request.arrayBuffer();
	if (body.byteLength > MAX_BODY_BYTES) {
		return Response.json(
			{ error: "Event is larger than 1 MB. Not saved." },
			{ status: 413 },
		);
	}

	const id = crypto.randomUUID();
	const receivedAt = Date.now();
	const headers = JSON.stringify(Object.fromEntries(request.headers));
	try {
		const text = exactText(body);
		const { eventId, heldReason } = await checkStripeEvent({
			header: request.headers.get("stripe-signature"),
			body,
			text,
			secret: env.STRIPE_WEBHOOK_SECRET,
			receivedAt,
		});
		const verifiedAt = heldReason ? null : receivedAt;
		const saved = await env.DB.prepare(SAVE_EVENT)
			.bind(
				id,
				eventId,
				receivedAt,
				verifiedAt,
				heldReason,
				headers,
				text ?? body,
			)
			.first<{ id: string }>();
		if (!saved) throw new Error("The database did not confirm the save");

		if (heldReason) return Response.json({ id, status: "held" });
		if (saved.id !== id) {
			return Response.json({ id: saved.id, status: "duplicate" });
		}
		return Response.json({ id, status: "accepted" });
	} catch (error) {
		// Never answer 200 for an event we don't have: an error makes the sender retry.
		console.error("Could not save event", error);
		return Response.json(
			{ error: "Not saved. Send it again." },
			{ status: 503 },
		);
	}
}

function notFound() {
	return Response.json({ error: "Unknown address." }, { status: 404 });
}
