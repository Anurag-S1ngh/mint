import type { IntakeEnv } from "./env";

/**
 * Changes a sender's secret and handles its held events. It has its own key:
 * the intake address is known to the sender, and that must not be enough.
 */
export async function setUpSender(
	request: Request,
	env: IntakeEnv,
	source: string,
	what: string | undefined,
) {
	if (!(await hasSetupKey(request, env.SETUP_KEY))) {
		return Response.json({ error: "Wrong setup key." }, { status: 401 });
	}
	if (what === "secret" && request.method === "PUT") {
		const { secret } = await readJson<{ secret?: unknown }>(request);
		// Also catches a Stripe API key pasted by mistake.
		if (typeof secret !== "string" || !/^whsec_\S+$/.test(secret.trim())) {
			return Response.json(
				{ error: 'A Stripe signing secret starts with "whsec_". Not changed.' },
				{ status: 400 },
			);
		}
		await env.DELIVERY.setSecret(source, secret.trim());
		return Response.json({ status: "changed" });
	}
	if (what === "held" && request.method === "GET") {
		return Response.json({ held: await env.DELIVERY.listHeld(source) });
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
			deleted: await env.DELIVERY.clearHeld(source, ids),
		});
	}
	return Response.json({ error: "Unknown address." }, { status: 404 });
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
