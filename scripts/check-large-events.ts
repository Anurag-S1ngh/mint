import { createHmac } from "node:crypto";

/**
 * Sends signed events from 100 KB up to just under 1 MB, one at a time, and one
 * over the limit, and one that is not valid text. Reads each back from the database and compares.
 * Usage: INTAKE_KEY=... STRIPE_WEBHOOK_SECRET=... bun scripts/check-large-events.ts <intake url>
 */
const SIZES = [100_000, 250_000, 500_000, 750_000, 990_000];
const COPIES = 10;
const TOO_LARGE = 1_000_001;

const base = process.argv[2]?.replace(/\/$/, "");
const key = process.env.INTAKE_KEY;
const secret = process.env.STRIPE_WEBHOOK_SECRET;
if (!base || !key || !secret) {
	console.error(
		"Usage: INTAKE_KEY=... STRIPE_WEBHOOK_SECRET=... bun scripts/check-large-events.ts <url>",
	);
	process.exit(1);
}

const started = Date.now();
let passed = true;
for (const size of SIZES) {
	const outcomes = [];
	for (let copy = 0; copy < COPIES; copy++) {
		outcomes.push(await sendAndCompare(size, `big${started}x${size}x${copy}`));
	}
	passed &&= outcomes.every((outcome) => outcome.unchanged);
	console.log(`${size / 1000} KB`, outcomes);
}
const notText = await sendAndCompare(1_000, `big${started}xbytes`, "latin1");
passed &&= notText.unchanged === true && notText.storedAs === "blob";
console.log("not valid text", notText);
const tooLarge = await send(
	Buffer.from(makeEvent(TOO_LARGE, "big")),
	TOO_LARGE,
);
passed &&= tooLarge.status === 413;
console.log("over 1 MB", tooLarge);
console.log(passed ? "PASSED" : "FAILED");
process.exit(passed ? 0 : 1);

async function sendAndCompare(
	size: number,
	run: string,
	encoding: "utf8" | "latin1" = "utf8",
) {
	// "é" as a single latin1 byte is not valid UTF-8.
	const text = makeEvent(size, run);
	const body = Buffer.from(
		encoding === "utf8" ? text : text.replace("Sample", "Samplé"),
		encoding,
	);
	const { status, ms } = await send(body, size);
	const response = await fetch(`${base}/check/${key}/saved/${run}`);
	if (!response.ok) return { status, ms, readBack: response.status };
	const { saved } = (await response.json()) as {
		saved: { sha256: string; stored_as: string }[];
	};
	const sha256 = new Bun.CryptoHasher("sha256").update(body).digest("hex");
	const unchanged = saved.length === 1 && saved[0]?.sha256 === sha256;
	return { status, ms, unchanged, storedAs: saved[0]?.stored_as };
}

async function send(body: Buffer<ArrayBuffer>, size: number) {
	const timestamp = Math.floor(Date.now() / 1000);
	const signature = createHmac("sha256", secret ?? "")
		.update(`${timestamp}.`)
		.update(body)
		.digest("hex");
	const sentAt = performance.now();
	const response = await fetch(
		`${base}/in/${key}/stripe?test=big${started}-${size}`,
		{
			method: "POST",
			headers: { "stripe-signature": `t=${timestamp},v1=${signature}` },
			body,
		},
	);
	await response.text();
	return {
		status: response.status,
		ms: Math.round(performance.now() - sentAt),
	};
}

/** A made-up order with enough items to reach exactly `size` bytes. */
function makeEvent(size: number, run: string) {
	const start = `{"id":"evt_${run}_0","type":"checkout.session.completed","items":[`;
	const item =
		'{"sku":"SKU-1","name":"Sample product","quantity":1,"price":499}';
	const end = '],"note":"';
	const room = size - start.length - end.length - 2;
	const count = Math.floor((room + 1) / (item.length + 1));
	const items = Array(count).fill(item).join(",");
	return `${start}${items}${end}${"x".repeat(room - items.length)}"}`;
}
