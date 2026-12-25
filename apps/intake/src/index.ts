import { MAX_HELD_BYTES, MAX_HELD_EVENTS } from "@mint/senders/held";
import { DEMO_LIMITS, day } from "@mint/senders/limits";
import { sampleEvent } from "@mint/senders/samples";
import { checkStripeEvent } from "@mint/senders/stripe";
import { exactText } from "./body";
import { readDeliveries, readSaved, setTestApp } from "./checks";
import type { IntakeEnv } from "./env";
import { MAX_BODY_BYTES } from "./limits";
import { cachedSender, latestSender, type Sender } from "./senders";
import { setUp } from "./setup";

// Plain Worker code and SQL on purpose: a framework and an ORM add startup
// work, and the free plan allows only 10 ms of CPU per request.
// The table is defined in packages/db/src/schema/events.ts.
// In what saves or counts an event, ?1 to ?5 are its ID, its sender, when it
// arrived, that day and its size.

// False once a demo sandbox has had its day's worth. The owner has no limit.
const HAS_ROOM = `EXISTS (
	SELECT 1 FROM senders s JOIN sandboxes b ON b.id = s.sandbox_id
	WHERE s.source = ?2 AND b.closed_at IS NULL AND (b.kind = 'owner' OR
		NOT EXISTS (SELECT 1 FROM usage WHERE sandbox_id = b.id AND day = ?4
			AND (events >= ${DEMO_LIMITS.events} OR bytes + ?5 > ${DEMO_LIMITS.bytes}))))`;

// The database decides what is a duplicate, so two copies arriving at the same
// moment can't both count.
const SAVE_EVENT = `
	INSERT INTO events
		(id, source, received_at, verified_at, deliveries_created_at, event_id,
		headers, body)
	SELECT ?1, ?2, ?3, ?3, ?3, ?6, ?7, ?8 WHERE ${HAS_ROOM}
	ON CONFLICT (source, event_id) WHERE verified_at IS NOT NULL
	DO UPDATE SET duplicates = duplicates + 1
	RETURNING id`;

// Saves nothing once too many are held. Held events are outside the unique
// index, so a fake can't block the genuine event.
const HOLD_EVENT = `
	INSERT INTO events
		(id, source, received_at, held_size, event_id, headers, body, held_reason,
		checked_version)
	SELECT ?1, ?2, ?3, ?5, ?6, ?7, ?8, ?9, ?10
	FROM senders WHERE source = ?2 AND ${HAS_ROOM}
		AND held_count < ${MAX_HELD_EVENTS} AND held_bytes + ?5 <= ${MAX_HELD_BYTES}
	RETURNING id`;
const COUNT_HELD = `
	UPDATE senders SET held_count = held_count + 1, held_bytes = held_bytes + ?3
	WHERE source = ?2 AND EXISTS (SELECT 1 FROM events WHERE id = ?1)`;
// Only the first refusal writes anything.
const NOTE_REFUSED = `
	UPDATE senders SET refused_at = ?3
	WHERE source = ?2 AND refused_at IS NULL
		AND (held_count >= ${MAX_HELD_EVENTS} OR held_bytes + ?4 > ${MAX_HELD_BYTES})
		AND NOT EXISTS (SELECT 1 FROM events WHERE id = ?1)`;

// Runs in the same transaction, after the save, and only for a demo.
const COUNT_USAGE = `
	INSERT INTO usage (sandbox_id, day, events, bytes)
	SELECT sandbox_id, ?4, 1, ?5 FROM senders
	WHERE source = ?2 AND ${HAS_ROOM}
		AND (?6 = 0 OR EXISTS (SELECT 1 FROM events WHERE id = ?1))
	ON CONFLICT (sandbox_id, day)
	DO UPDATE SET events = events + 1, bytes = bytes + excluded.bytes`;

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
		if (area === "setup") return setUp(request, env, key, name);
		if (request.method === "POST" && area === "in") {
			if (name === "stripe" || name === "test") {
				return saveEvent(request, env, ctx, key ?? "", name);
			}
		}
		if (key !== env.INTAKE_KEY) return notFound();
		if (request.method === "GET" && area === "check") {
			if (name === "saved" && run) return readSaved(env, run);
			if (name === "deliveries" && run) return readDeliveries(env, run);
		}
		if (request.method === "PUT" && area === "check" && name && run) {
			return setTestApp(env, name, run);
		}
		return notFound();
	},
} satisfies ExportedHandler<IntakeEnv>;

async function saveEvent(
	request: Request,
	env: IntakeEnv,
	ctx: ExecutionContext,
	key: string,
	kind: Sender["kind"],
) {
	let body = await request.arrayBuffer();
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
		const known = await cachedSender(env, key);
		if (known?.kind !== kind) return notFound();
		if (known.full) return refuse(known.full, 503);

		if (kind === "test" && body.byteLength === 0) {
			const sample = JSON.stringify(sampleEvent(receivedAt));
			body = new TextEncoder().encode(sample).buffer;
		}
		const text = exactText(body);
		const test = kind === "test" ? checkTestEvent(text) : null;
		if (test?.error) return refuse(test.error, 400);
		const check = async (sender: Sender) => ({
			...(test ??
				(await checkStripeEvent({
					header: request.headers.get("stripe-signature"),
					body,
					text,
					secret: sender.secret,
					receivedAt,
				}))),
			sender,
		});
		let checked = await check(known);
		if (checked.heldReason) {
			// The secret may just have changed, so look again before holding it.
			const latest = await latestSender(env, key);
			if (!latest) return notFound();
			checked = await check(latest);
		}
		const { eventId, heldReason, sender } = checked;
		const { source } = sender;
		const size = body.byteLength + Buffer.byteLength(headers);
		const common = [id, source, receivedAt, day(receivedAt)];
		// The owner has no limits, so there is nothing to count.
		const countUsage = (heldOnly: 0 | 1) =>
			sender.demo
				? [env.DB.prepare(COUNT_USAGE).bind(...common, size, heldOnly)]
				: [];

		if (heldReason) {
			const [held] = await env.DB.batch([
				env.DB.prepare(HOLD_EVENT).bind(
					...common,
					size,
					eventId,
					headers,
					text ?? body,
					heldReason,
					sender.version,
				),
				env.DB.prepare(COUNT_HELD).bind(id, source, size),
				env.DB.prepare(NOTE_REFUSED).bind(id, source, receivedAt, size),
				...countUsage(1),
			]);
			if (held?.results.length) return Response.json({ id, status: "held" });
			const used = await whyNoRoom(env, sender, receivedAt, size);
			if (used) return used;
			return refuse(
				"Too many unconfirmed events. Not saved. Send it again.",
				503,
			);
		}

		// One transaction: an event is never saved without its deliveries.
		const [savedEvent, created] = await env.DB.batch<
			{ id: string } & { app_id: string }
		>([
			env.DB.prepare(SAVE_EVENT).bind(
				...common,
				size,
				eventId,
				headers,
				text ?? body,
			),
			env.DB.prepare(CREATE_DELIVERIES).bind(id, receivedAt),
			...countUsage(0),
		]);
		const saved = savedEvent?.results[0];
		if (!saved) {
			const used = await whyNoRoom(env, sender, receivedAt, size);
			if (used) return used;
			throw new Error("The database did not confirm the save");
		}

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

/** Any JSON object will do. Without an ID of its own, each one is a new event. */
function checkTestEvent(text: string | null) {
	try {
		const event = JSON.parse(text ?? "");
		if (event && typeof event === "object" && !Array.isArray(event)) {
			const eventId = typeof event.id === "string" ? event.id : null;
			return { eventId, heldReason: null, error: null };
		}
	} catch {}
	return {
		eventId: null,
		heldReason: null,
		error: "Send a JSON object, or no body to get a made-up order. Not saved.",
	};
}

/** Asked only after a refusal, so a normal event costs no extra read. */
async function whyNoRoom(
	env: IntakeEnv,
	{ source, demo }: Sender,
	now: number,
	size: number,
) {
	if (!demo) return null;
	const row = await env.DB.prepare(
		`SELECT b.closed_at IS NULL AS open, u.events, u.bytes
		FROM senders s JOIN sandboxes b ON b.id = s.sandbox_id
		LEFT JOIN usage u ON u.sandbox_id = b.id AND u.day = ?2
		WHERE s.source = ?1`,
	)
		.bind(source, day(now))
		.first<{ open: number; events: number | null; bytes: number | null }>();
	if (!row?.open) return notFound();
	if ((row.events ?? 0) >= DEMO_LIMITS.events) {
		return refuse(
			`This demo has used its ${DEMO_LIMITS.events} events for today. Not saved. It starts again at midnight UTC.`,
			429,
		);
	}
	if ((row.bytes ?? 0) + size > DEMO_LIMITS.bytes) {
		return refuse(
			`This demo has used its ${DEMO_LIMITS.bytes / 1_000_000} MB for today. Not saved. It starts again at midnight UTC.`,
			429,
		);
	}
	return null;
}

/** Any answer but 200 makes a real sender try again later. */
function refuse(error: string, status: 400 | 429 | 503) {
	return Response.json({ error }, { status });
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
