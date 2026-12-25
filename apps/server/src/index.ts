import type { Context as ApiContext, Delivery } from "@mint/api/context";
import { appRouter } from "@mint/api/routers/index";
import { ORPCError, onError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import { type Context, Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";

import { networkOf } from "./network";

export type ServerEnv = {
	DB: D1Database;
	DELIVERY: Delivery;
	INTAKE: { fetch(url: string, init: RequestInit): Promise<Response> };
	INTAKE_URL: string;
	TEST_APP_URL: string;
};

const YEAR = 365 * 24 * 60 * 60;

const rpc = new RPCHandler(appRouter, {
	interceptors: [
		onError((error) => {
			// The others are answers to the visitor, not faults.
			const expected = error instanceof ORPCError && error.status < 500;
			if (!expected) console.error("Request failed", error);
		}),
	],
});

const app = new Hono<{ Bindings: ServerEnv }>();

app.all("/rpc/*", async (c) => {
	// Another site must not be able to act with a visitor's cookie, or put
	// somebody else's sandbox in their browser.
	const origin = c.req.header("origin");
	if (origin && origin !== new URL(c.req.url).origin) {
		return c.json({ error: "Not allowed from another site." }, 403);
	}
	const { matched, response } = await rpc.handle(c.req.raw, {
		prefix: "/rpc",
		context: contextOf(c),
	});
	if (!matched) return c.notFound();
	c.header("cache-control", "no-store");
	return c.newResponse(response.body, response);
});

function contextOf(c: Context<{ Bindings: ServerEnv }>): ApiContext {
	const { DB, DELIVERY, INTAKE, INTAKE_URL, TEST_APP_URL } = c.env;
	// Browsers accept a "__Host-" cookie only from this exact site over HTTPS.
	const { protocol, origin } = new URL(c.req.url);
	const secure = protocol === "https:";
	const cookie = secure ? "__Host-mint" : "mint";
	return {
		db: DB,
		delivery: DELIVERY,
		intake: INTAKE,
		intakeUrl: withoutSlash(INTAKE_URL),
		testAppUrl: withoutSlash(TEST_APP_URL),
		webUrl: origin,
		key: getCookie(c, cookie) ?? null,
		setKey: (key) =>
			setCookie(c, cookie, key, {
				httpOnly: true,
				secure,
				sameSite: "Lax",
				path: "/",
				maxAge: YEAR,
			}),
		network: networkOf(c.req.header("cf-connecting-ip")),
	};
}

function withoutSlash(url: string) {
	return url.replace(/\/$/, "");
}

export default app;
