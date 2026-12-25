/** The setup calls of a running Mint. */
const base = process.argv[2]?.replace(/\/$/, "");
const key = process.env.SETUP_KEY;
if (!base || !key) {
	console.error("Needs SETUP_KEY and the intake url.");
	process.exit(1);
}

export type HeldEvent = {
	id: string;
	event_id: string | null;
	received_at: number;
	held_reason: string | null;
	held_size: number | null;
	/** Still to be checked with the current secret. */
	checking: number;
};

async function call<T>(method: string, what: string, body?: unknown) {
	const response = await fetch(`${base}/setup/stripe/${what}`, {
		method,
		headers: { authorization: `Bearer ${key}` },
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	const reply = (await response.json()) as T & { error?: string };
	if (!response.ok) throw new Error(reply.error ?? `${response.status}`);
	return reply;
}

export const setSecret = (secret: string) => call("PUT", "secret", { secret });

export async function listHeld() {
	return (await call<{ held: HeldEvent[] }>("GET", "held")).held;
}

export async function clearHeld(ids: string[]) {
	return (await call<{ deleted: number }>("DELETE", "held", { ids })).deleted;
}
