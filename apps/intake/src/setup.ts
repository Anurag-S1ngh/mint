import { OWNER } from "@mint/senders/limits";

import type { IntakeEnv } from "./env";

/**
 * What the owner can do until there is a dashboard. It has its own key: senders
 * know the intake address, and that must not be enough.
 */
export async function setUp(
	request: Request,
	env: IntakeEnv,
	area: string | undefined,
	what: string | undefined,
) {
	if (!(await hasSetupKey(request, env.SETUP_KEY))) {
		return Response.json({ error: "Wrong setup key." }, { status: 401 });
	}
	if (area === "stripe") return setUpSender(request, env, what);
	if (area === "replays" && what) return replay(request, env, what);
	if (area === "outages" && request.method === "GET") {
		return Response.json({ outages: await env.DELIVERY.listOutages(OWNER) });
	}
	return unknownAddress();
}

/** Looks at, starts, follows or stops sending events again. */
async function replay(request: Request, env: IntakeEnv, id: string) {
	if (id === "preview" && request.method === "POST") {
		return answer(
			await env.DELIVERY.previewReplay(OWNER, await readJson(request)),
		);
	}
	if (!/^[0-9a-f-]{36}$/.test(id)) return unknownAddress();
	if (request.method === "PUT") {
		const { choice, expected } = await readJson<{
			choice?: unknown;
			expected?: unknown;
		}>(request);
		if (typeof expected !== "number") {
			return Response.json(
				{ error: "Look at the preview first." },
				{ status: 400 },
			);
		}
		return answer(await env.DELIVERY.startReplay(OWNER, id, choice, expected));
	}
	if (request.method === "GET") {
		return answer(await env.DELIVERY.replayProgress(OWNER, id));
	}
	if (request.method === "DELETE") {
		return answer(await env.DELIVERY.stopReplay(OWNER, id));
	}
	return unknownAddress();
}

function answer(result: object | null) {
	if (!result) return unknownAddress();
	return Response.json(result, { status: "error" in result ? 400 : 200 });
}

function unknownAddress() {
	return Response.json({ error: "Unknown address." }, { status: 404 });
}

/** Changes a sender's secret and handles its held events. */
async function setUpSender(
	request: Request,
	env: IntakeEnv,
	what: string | undefined,
) {
	if (what === "secret" && request.method === "PUT") {
		const { secret } = await readJson<{ secret?: unknown }>(request);
		// Also catches a Stripe API key pasted by mistake.
		if (typeof secret !== "string" || !/^whsec_\S+$/.test(secret.trim())) {
			return Response.json(
				{ error: 'A Stripe signing secret starts with "whsec_". Not changed.' },
				{ status: 400 },
			);
		}
		await env.DELIVERY.setSecret(OWNER, secret.trim());
		return Response.json({ status: "changed" });
	}
	if (what === "held" && request.method === "GET") {
		return Response.json({ held: await env.DELIVERY.listHeld(OWNER) });
	}
	if (what === "held" && request.method === "DELETE") {
		const { ids } = await readJson<{ ids?: unknown }>(request);
		if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string")) {
			return Response.json(
				{ error: "Say which held events to delete." },
				{ status: 400 },
			);
		}
		return Response.json({
			deleted: await env.DELIVERY.clearHeld(OWNER, ids),
		});
	}
	return unknownAddress();
}

async function readJson<T>(request: Request) {
	return ((await request.json().catch(() => null)) ?? {}) as T;
}

/** Compares hashes, so the reply time says nothing about the key. */
async function hasSetupKey(request: Request, key: string) {
	const given = request.headers.get("authorization")?.replace(/^Bearer /, "");
	if (!given || !key) return false;
	return (await sha256(given)) === (await sha256(key));
}

async function sha256(text: string) {
	const hash = await crypto.subtle.digest("SHA-256", Buffer.from(text));
	return Buffer.from(hash).toString("hex");
}
