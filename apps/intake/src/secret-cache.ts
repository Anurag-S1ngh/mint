import { loadSecret, type SigningSecret } from "@mint/senders/secret";

import type { IntakeEnv } from "./env";

const KEEP_FOR = 60_000;

let cached: (SigningSecret & { until: number }) | undefined;

/** Saves a database read per event. May be up to a minute old. */
export async function cachedSecret(env: IntakeEnv) {
	return cached && cached.until > Date.now() ? cached : latestSecret(env);
}

export async function latestSecret(env: IntakeEnv) {
	const secret = await loadSecret(env.DB, "stripe", env.STRIPE_WEBHOOK_SECRET);
	cached = { ...secret, until: Date.now() + KEEP_FOR };
	return cached;
}

/** For tests: every Worker starts without one. */
export function forgetSecret() {
	cached = undefined;
}
