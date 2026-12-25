import type { Choice, Preview, Progress } from "../packages/senders/src/replay";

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

async function call<T>(method: string, path: string, body?: unknown) {
	const response = await fetch(`${base}/setup/${path}`, {
		method,
		headers: { authorization: `Bearer ${key}` },
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	const reply = (await response.json()) as T & { error?: string };
	if (!response.ok) throw new Error(reply.error ?? `${response.status}`);
	return reply;
}

export const setSecret = (secret: string) =>
	call("PUT", "stripe/secret", { secret });

export async function listHeld() {
	return (await call<{ held: HeldEvent[] }>("GET", "stripe/held")).held;
}

export async function clearHeld(ids: string[]) {
	return (await call<{ deleted: number }>("DELETE", "stripe/held", { ids }))
		.deleted;
}

export type Outage = {
	id: string;
	app: string;
	started_at: number;
	recovered_at: number | null;
	events: number;
	undelivered: number;
};

export async function listOutages() {
	return (await call<{ outages: Outage[] }>("GET", "outages")).outages;
}

export const previewReplay = (choice: Choice) =>
	call<Preview>("POST", "replays/preview", choice);

export const startReplay = (id: string, choice: Choice, expected: number) =>
	call<Progress>("PUT", `replays/${id}`, { choice, expected });

export const replayProgress = (id: string) =>
	call<Progress>("GET", `replays/${id}`);

export const stopReplay = (id: string) =>
	call<Progress>("DELETE", `replays/${id}`);
