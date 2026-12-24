/**
 * Sends 100 events in 10 seconds, then reads the database back and compares.
 * Usage: INTAKE_KEY=... bun scripts/check-intake.ts <intake url>
 */
const TOTAL = 100;
const WINDOW_MS = 10_000;

const base = process.argv[2]?.replace(/\/$/, "");
const key = process.env.INTAKE_KEY;
if (!base || !key) {
	console.error("Usage: INTAKE_KEY=... bun scripts/check-intake.ts <url>");
	process.exit(1);
}

const source = `load-${Date.now()}`;
const started = performance.now();

const results = await Promise.all(
	Array.from({ length: TOTAL }, async (_, i) => {
		await Bun.sleep((i * WINDOW_MS) / TOTAL);
		const body = makeEvent(i);
		const sentAt = performance.now();
		try {
			const response = await fetch(`${base}/in/${key}/${source}`, {
				method: "POST",
				headers: { "content-type": "application/json" },
				body,
			});
			const text = await response.text();
			return {
				status: String(response.status),
				ms: performance.now() - sentAt,
				id: response.ok ? (JSON.parse(text) as { id: string }).id : undefined,
				sha256: new Bun.CryptoHasher("sha256").update(body).digest("hex"),
			};
		} catch (error) {
			return { status: String(error), ms: performance.now() - sentAt };
		}
	}),
);
const seconds = (performance.now() - started) / 1000;

const response = await fetch(`${base}/check/${key}/saved/${source}`);
if (!response.ok) throw new Error(`Could not read back: ${response.status}`);
const { saved } = (await response.json()) as {
	saved: { id: string; sha256: string }[];
};

const stored = new Map(saved.map((row) => [row.id, row.sha256]));
const accepted = results.filter((r) => r.id);
const intact = accepted.filter((r) => r.id && stored.get(r.id) === r.sha256);
const times = results.map((r) => r.ms).sort((a, b) => a - b);
const at = (p: number) => Math.round(times[Math.ceil(p * TOTAL) - 1] ?? 0);

console.log({
	source,
	sent: TOTAL,
	seconds: Number(seconds.toFixed(1)),
	statuses: Object.fromEntries(
		Map.groupBy(results, (r) => r.status)
			.entries()
			.map(([status, list]) => [status, list.length]),
	),
	accepted: accepted.length,
	savedUnchanged: intact.length,
	rowsInDatabase: saved.length,
	replyMs: { median: at(0.5), p95: at(0.95), slowest: at(1) },
});
process.exit(intact.length === TOTAL && saved.length === TOTAL ? 0 : 1);

/** Made-up order events from about 1 to 50 KB, with non-English text. */
function makeEvent(i: number) {
	return JSON.stringify({
		id: `evt_test_${i}`,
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
