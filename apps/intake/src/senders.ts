import { OWNER, whyFull } from "@mint/senders/limits";
import { loadSecret, type SigningSecret } from "@mint/senders/secret";

import type { IntakeEnv } from "./env";

const KEEP_FOR = 60_000;
/** Enough for every busy sandbox, without growing forever. */
const MOST_KEPT = 200;

/** Who an intake address belongs to, and how to check their events. */
export type Sender = SigningSecret & {
	/** Matches `events.source`. */
	source: string;
	/** What it sends. A `test` sender needs no signature. */
	kind: "stripe" | "test";
	/** Has daily limits. */
	demo: boolean;
	/** Why Mint can't take demo events right now. */
	full: string | null;
};

/** One answer for every demo, so a flood of fakes can't make us count again. */
let fullness: { why: string | null; until: number } | undefined;

const cache = new Map<string, { sender: Sender; until: number }>();

/** Saves database reads per event. May be up to a minute old. */
export async function cachedSender(env: IntakeEnv, key: string) {
	const cached = cache.get(key);
	return cached && cached.until > Date.now()
		? cached.sender
		: latestSender(env, key);
}

/** Null if nobody has this address. */
export async function latestSender(env: IntakeEnv, key: string) {
	cache.delete(key);
	const row = await findSender(env, key);
	if (!row) return null;
	const demo = row.sandbox_id !== OWNER;
	const [secret, full] = await Promise.all([
		loadSecret(env.DB, row.source, env.STRIPE_WEBHOOK_SECRET),
		demo ? cachedWhyFull(env.DB) : null,
	]);
	const sender: Sender = {
		...secret,
		source: row.source,
		kind: row.kind,
		demo,
		full,
	};
	if (cache.size >= MOST_KEPT) {
		const oldest = cache.keys().next().value;
		if (oldest !== undefined) cache.delete(oldest);
	}
	cache.set(key, { sender, until: Date.now() + KEEP_FOR });
	return sender;
}

function findSender(env: IntakeEnv, key: string) {
	const found = "SELECT source, sandbox_id, kind FROM senders WHERE";
	const statement =
		key === env.INTAKE_KEY
			? env.DB.prepare(`${found} source = 'stripe' AND sandbox_id = ?`).bind(
					OWNER,
				)
			: env.DB.prepare(`${found} address_key = ?`).bind(key);
	return statement.first<{
		source: string;
		sandbox_id: string;
		kind: Sender["kind"];
	}>();
}

/** For tests: every Worker starts without any. */
export function forgetSenders() {
	cache.clear();
	fullness = undefined;
}

async function cachedWhyFull(db: D1Database) {
	const now = Date.now();
	if (!fullness || fullness.until <= now) {
		fullness = { why: await whyFull(db, now), until: now + KEEP_FOR };
	}
	return fullness.why;
}
