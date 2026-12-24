import type { IntakeEnv } from "./env";

// Temporary: answers the questions the Cloudflare docs leave open.
// Remove once delivery is built.

/** Calls the test app over its public address and over the internal link. */
export async function reachTestApp(env: IntakeEnv) {
	const url = `${env.TEST_APP_URL.replace(/\/$/, "")}/ok`;
	const [publicAddress, serviceBinding] = await Promise.all([
		call((init) => fetch(url, init)),
		call((init) => env.TEST_APP.fetch(url, init)),
	]);
	return Response.json({ url, publicAddress, serviceBinding });
}

/** Lists what was really stored for one test run, with a hash of each body. */
export async function readSaved(env: IntakeEnv, run: string) {
	const { results } = await env.DB.prepare(
		`SELECT id, verified_at IS NOT NULL AS verified, held_reason, duplicates,
			typeof(body) AS stored_as, body
		FROM events WHERE source = 'stripe' AND event_id GLOB ?`,
	)
		.bind(`evt_${run}_*`)
		.all<{
			id: string;
			verified: number;
			held_reason: string | null;
			duplicates: number;
			stored_as: "text" | "blob";
			body: string | number[];
		}>();

	const saved = await Promise.all(
		results.map(async ({ body, ...row }) => ({
			...row,
			sha256: Buffer.from(
				await crypto.subtle.digest(
					"SHA-256",
					typeof body === "string" ? Buffer.from(body) : new Uint8Array(body),
				),
			).toString("hex"),
		})),
	);
	return Response.json({ saved });
}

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
