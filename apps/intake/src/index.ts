import { MAX_HELD_BYTES, MAX_HELD_EVENTS } from "@mint/senders/held";
import type { SigningSecret } from "@mint/senders/secret";
import { checkStripeEvent } from "@mint/senders/stripe";
import { exactText } from "./body";
import { reachTestApp, readDeliveries, readSaved, setTestApp } from "./checks";
import type { IntakeEnv } from "./env";
import { MAX_BODY_BYTES } from "./limits";
import { cachedSecret, latestSecret } from "./secret-cache";
import { setUpSender } from "./setup";

// Plain Worker code and SQL on purpose: a framework and an ORM add startup
// work, and the free plan allows only 10 ms of CPU per request.
// The table is defined in packages/db/src/schema/events.ts.
// The database decides what is a duplicate, so two copies arriving at the same
// moment can't both count.
const SAVE_EVENT = `
	INSERT INTO events
		(id, source, event_id, received_at, verified_at, deliveries_created_at,
		headers, body)
	VALUES (?1, 'stripe', ?2, ?3, ?3, ?3, ?4, ?5)
	ON CONFLICT (source, event_id) WHERE verified_at IS NOT NULL
	DO UPDATE SET duplicates = duplicates + 1
	RETURNING id`;

// Saves nothing once too many are held. Held events are outside the unique
// index, so a fake can't block the genuine event.
const HOLD_EVENT = `
	INSERT INTO events
		(id, source, event_id, received_at, held_reason, checked_version,
		held_size, headers, body)
	SELECT ?1, 'stripe', ?2, ?3, ?4, ?5, ?6, ?7, ?8
	FROM senders WHERE source = 'stripe'
		AND held_count < ${MAX_HELD_EVENTS} AND held_bytes + ?6 <= ${MAX_HELD_BYTES}
	RETURNING id`;
const COUNT_HELD = `
	UPDATE senders SET held_count = held_count + 1, held_bytes = held_bytes + ?2
	WHERE source = 'stripe' AND EXISTS (SELECT 1 FROM events WHERE id = ?1)`;
// Only the first refusal writes anything.
const NOTE_REFUSED = `
	UPDATE senders SET refused_at = ?2
	WHERE source = 'stripe' AND refused_at IS NULL
		AND NOT EXISTS (SELECT 1 FROM events WHERE id = ?1)`;

// A duplicate was not inserted under our new ID, so it creates nothing here.
const CREATE_DELIVERIES = `
	INSERT INTO deliveries (event_id, app_id, created_at, due_at)
	SELECT events.id, app_sources.app_id, ?2, ?2
	FROM events
	JOIN app_sources ON app_sources.source = events.source
		AND app_sources.chosen_at <= events.received_at
	WHERE events.id = ?1 AND events.verified_at IS NOT NULL
	RETURNING app_id`;

export default {
	async fetch(request, env, ctx) {
		const [, area, key, name, run] = new URL(request.url).pathname.split("/");
		if (area === "setup" && key === "stripe") {
			return setUpSender(request, env, key, name);
		}
		if (key !== env.INTAKE_KEY) return notFound();

		if (request.method === "POST" && area === "in" && name === "stripe") {
			return saveStripeEvent(request, env, ctx);
		}
		if (request.method === "GET" && area === "check") {
			if (name === "test-app") return reachTestApp(env);
			if (name === "saved" && run) return readSaved(env, run);
			if (name === "deliveries" && run) return readDeliveries(env, run);
		}
		if (request.method === "PUT" && area === "check" && name && run) {
			return setTestApp(env, name, run);
		}
		return notFound();
	},
} satisfies ExportedHandler<IntakeEnv>;

async function saveStripeEvent(
	request: Request,
	env: IntakeEnv,
	ctx: ExecutionContext,
) {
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
		const check = async (signing: SigningSecret) => ({
			...(await checkStripeEvent({
				header: request.headers.get("stripe-signature"),
				body,
				text,
				secret: signing.secret,
				receivedAt,
			})),
			version: signing.version,
		});
		let checked = await check(await cachedSecret(env));
		// The secret may just have changed, so look again before holding it.
		if (checked.heldReason) checked = await check(await latestSecret(env));
		const { eventId, heldReason, version } = checked;

		if (heldReason) {
			const size = body.byteLength + Buffer.byteLength(headers);
			const [held] = await env.DB.batch([
				env.DB.prepare(HOLD_EVENT).bind(
					id,
					eventId,
					receivedAt,
					heldReason,
					version,
					size,
					headers,
					text ?? body,
				),
				env.DB.prepare(COUNT_HELD).bind(id, size),
				env.DB.prepare(NOTE_REFUSED).bind(id, receivedAt),
			]);
			if (held?.results.length) return Response.json({ id, status: "held" });
			return Response.json(
				{ error: "Too many unconfirmed events. Not saved. Send it again." },
				{ status: 503 },
			);
		}

		// One transaction: an event is never saved without its deliveries.
		const [savedEvent, created] = await env.DB.batch<
			{ id: string } & { app_id: string }
		>([
			env.DB.prepare(SAVE_EVENT).bind(
				id,
				eventId,
				receivedAt,
				headers,
				text ?? body,
			),
			env.DB.prepare(CREATE_DELIVERIES).bind(id, receivedAt),
		]);
		const saved = savedEvent?.results[0];
		if (!saved) throw new Error("The database did not confirm the save");

		const appIds = created?.results.map((row) => row.app_id) ?? [];
		if (appIds.length > 0) ctx.waitUntil(wake(env, appIds));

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

/** Only makes delivery start sooner. If this is lost, the sweep starts it. */
async function wake(env: IntakeEnv, appIds: string[]) {
	try {
		await env.DELIVERY.wake(appIds);
	} catch (error) {
		console.error("Could not wake delivery", error);
	}
}

function notFound() {
	return Response.json({ error: "Unknown address." }, { status: 404 });
}
