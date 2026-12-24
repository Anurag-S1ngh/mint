import { createHmac } from "node:crypto";

/**
 * Sends 100 signed events in 10 seconds, then repeats 10 of them and sends 5
 * with a bad signature. Reads the database back and compares.
 * Usage: INTAKE_KEY=... STRIPE_WEBHOOK_SECRET=... bun scripts/check-intake.ts <intake url>
 */
const TOTAL = 100;
const WINDOW_MS = 10_000;
const REPEATED = 10;
const FORGED = 5;

const base = process.argv[2]?.replace(/\/$/, "");
const key = process.env.INTAKE_KEY;
const secret = process.env.STRIPE_WEBHOOK_SECRET;
if (!base || !key || !secret) {
	console.error(
		"Usage: INTAKE_KEY=... STRIPE_WEBHOOK_SECRET=... bun scripts/check-intake.ts <url>",
	);
	process.exit(1);
}

const run = `load${Date.now()}`;
const bodies = Array.from({ length: TOTAL }, (_, i) => makeEvent(i));
const started = performance.now();
const results = await Promise.all(
	bodies.map(async (body, i) => {
		await Bun.sleep((i * WINDOW_MS) / TOTAL);
		return send(body, secret, "main");
	}),
);
const seconds = (performance.now() - started) / 1000;

// Brand-new events sent as two copies at once: the hardest case for duplicates.
const pairs = await Promise.all(
	Array.from({ length: REPEATED }, (_, i) => {
		const body = makeEvent(TOTAL + i);
		return [send(body, secret), send(body, secret)];
	}).flat(),
);
const repeats = await Promise.all(
	bodies.slice(0, REPEATED).map((body) => send(body, secret)),
);
const forged = await Promise.all(
	bodies.slice(0, FORGED).map((body) => send(body, "whsec_wrong")),
);

const response = await fetch(`${base}/check/${key}/saved/${run}`);
if (!response.ok) throw new Error(`Could not read back: ${response.status}`);
const { saved } = (await response.json()) as {
	saved: {
		id: string;
		verified: number;
		held_reason: string | null;
		duplicates: number;
		sha256: string;
	}[];
};

const stored = new Map(saved.map((row) => [row.id, row]));
const intact = results.filter(
	(r) => r.id && stored.get(r.id)?.verified && matches(r),
);
const heldIntact = forged.filter(
	(r) => r.id && !stored.get(r.id)?.verified && matches(r),
);
const times = results.map((r) => r.ms).sort((a, b) => a - b);
const at = (p: number) => Math.round(times[Math.ceil(p * TOTAL) - 1] ?? 0);

const summary = {
	run,
	sent: TOTAL,
	seconds: Number(seconds.toFixed(1)),
	replies: count(results),
	savedUnchanged: intact.length,
	replyMs: { median: at(0.5), p95: at(0.95), slowest: at(1) },
	twoCopiesAtOnce: count(pairs),
	sentAgainLater: count(repeats),
	badSignature: count(forged),
	heldUnchanged: heldIntact.length,
	countedInDatabase: saved.filter((row) => row.verified).length,
	duplicatesNoted: saved.reduce((sum, row) => sum + row.duplicates, 0),
};
console.log(summary);

const passed =
	summary.savedUnchanged === TOTAL &&
	summary.heldUnchanged === FORGED &&
	summary.countedInDatabase === TOTAL + REPEATED &&
	summary.duplicatesNoted === REPEATED * 2;
console.log(passed ? "PASSED" : "FAILED");
process.exit(passed ? 0 : 1);

async function send(body: string, signingSecret: string, part = "extra") {
	// Intake ignores the query. It labels each request in Cloudflare's logs.
	const url = `${base}/in/${key}/stripe?test=${run}-${part}`;
	const timestamp = Math.floor(Date.now() / 1000);
	const signature = createHmac("sha256", signingSecret)
		.update(`${timestamp}.${body}`)
		.digest("hex");
	const sha256 = new Bun.CryptoHasher("sha256").update(body).digest("hex");
	const sentAt = performance.now();
	try {
		const reply = await fetch(url, {
			method: "POST",
			headers: {
				"content-type": "application/json",
				"stripe-signature": `t=${timestamp},v1=${signature}`,
			},
			body,
		});
		const text = await reply.text();
		const ms = performance.now() - sentAt;
		if (!reply.ok) return { status: String(reply.status), ms, sha256 };
		const { id, status } = JSON.parse(text) as { id: string; status: string };
		return { status: `${reply.status} ${status}`, ms, sha256, id };
	} catch (error) {
		return { status: String(error), ms: performance.now() - sentAt, sha256 };
	}
}

function matches(result: { id?: string; sha256: string }) {
	return stored.get(result.id ?? "")?.sha256 === result.sha256;
}

function count(list: { status: string }[]) {
	return Object.fromEntries(
		Map.groupBy(list, (r) => r.status)
			.entries()
			.map(([status, group]) => [status, group.length]),
	);
}

/** Made-up order events from about 1 to 50 KB, with non-English text. */
function makeEvent(i: number) {
	return JSON.stringify({
		id: `evt_${run}_${i}`,
		type: "checkout.session.completed",
		data: {
			customer: `Zoë 테스트 ${i}`,
			email: `customer${i}@example.com`,
			amount: 1000 + i,
			items: Array.from({ length: 5 + (i % 10) * 45 }, (_, n) => ({
				sku: `SKU-${n}`,
				name: `Sample product number ${n}`,
				quantity: 1,
				price: 499,
			})),
		},
	});
}
