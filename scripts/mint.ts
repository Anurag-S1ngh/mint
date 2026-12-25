import { createHmac } from "node:crypto";

/** What the delivery checks need from a running Mint. */
const base = process.argv[2]?.replace(/\/$/, "");
const key = process.env.INTAKE_KEY;
const secret = process.env.STRIPE_WEBHOOK_SECRET;
if (!base || !key || !secret) {
	console.error(
		"Usage: INTAKE_KEY=... STRIPE_WEBHOOK_SECRET=... bun <script> <intake url>",
	);
	process.exit(1);
}
const signingSecret = secret;

export type AppStatus = {
	app: string;
	paused: number;
	status: "waiting" | "delivered" | "needs_you";
	deliveries: number;
	attempts: number;
	slowest_ms: number | null;
	last_delivered_at: number | null;
	/** Attempts where the app's reply repeated the ID we sent it. */
	confirmed: number;
};

export async function setApp(
	id: "steady" | "switchable" | "shopify-only",
	mode: "ok" | "fail" | "slow",
) {
	const url = `${base}/check/${key}/${id}/${mode}`;
	const response = await fetch(url, { method: "PUT" });
	if (!response.ok) throw new Error(`Could not set ${id}: ${response.status}`);
}

/** Sends made-up events and returns how many were accepted. */
export async function sendEvents(
	run: string,
	count: number,
	overMs = 0,
	signWith = signingSecret,
) {
	const accepted = await Promise.all(
		Array.from({ length: count }, async (_, i) => {
			await Bun.sleep((i * overMs) / count);
			const body = JSON.stringify({
				id: `evt_${run}_${i}`,
				type: "checkout.session.completed",
				customer: `Zoë 테스트 ${i}`,
			});
			const timestamp = Math.floor(Date.now() / 1000);
			const signature = createHmac("sha256", signWith)
				.update(`${timestamp}.${body}`)
				.digest("hex");
			const response = await fetch(`${base}/in/${key}/stripe`, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"stripe-signature": `t=${timestamp},v1=${signature}`,
				},
				body,
			});
			return response.ok;
		}),
	);
	return accepted.filter(Boolean).length;
}

export async function readApps(run: string) {
	const response = await fetch(`${base}/check/${key}/deliveries/${run}`);
	if (!response.ok) throw new Error(`Could not read: ${response.status}`);
	const { apps } = (await response.json()) as { apps: AppStatus[] };
	return (app: string, status: AppStatus["status"]) =>
		apps.find((row) => row.app === app && row.status === status);
}

/** Checks once a second until `done` returns something, or time runs out. */
export async function waitFor<T>(
	seconds: number,
	done: () => Promise<T | undefined | false>,
) {
	const started = Date.now();
	while (Date.now() - started < seconds * 1000) {
		const result = await done();
		if (result) return { result, seconds: (Date.now() - started) / 1000 };
		await Bun.sleep(1000);
	}
	return undefined;
}
