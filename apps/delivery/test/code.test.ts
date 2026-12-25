import { expect, test } from "bun:test";
import { checkStripeEvent } from "@mint/senders/stripe";

import { sendCode } from "../src/code";

const app = {
	id: "a",
	url: "https://shop.example.com/webhooks",
	secret: "whsec_shop",
	code: "012345",
};

test("the code is signed like an event, and redirects aren't followed", async () => {
	let sent: { url: string; init: RequestInit } | undefined;
	const reply = await sendCode(app, async (url, init) => {
		sent = { url, init };
		return new Response("private", {
			status: 302,
			headers: { location: "https://10.0.0.5/" },
		});
	});
	// Only the status: the answer may be a stranger's.
	expect(reply).toEqual({ status: 302, error: null });
	expect(sent?.url).toBe(app.url);
	expect(sent?.init.redirect).toBe("manual");
	const body = sent?.init.body as Uint8Array<ArrayBuffer>;
	const text = new TextDecoder().decode(body);
	expect(JSON.parse(text)).toMatchObject({ type: "mint.code", code: "012345" });
	const { heldReason } = await checkStripeEvent({
		header: new Headers(sent?.init.headers).get("stripe-signature"),
		body: body.slice().buffer,
		text,
		secret: app.secret,
		receivedAt: Date.now(),
	});
	expect(heldReason).toBeNull();
});

test("an app that can't be reached gives a reason", async () => {
	const reply = await sendCode(app, async () => {
		throw new Error("Connection refused");
	});
	expect(reply).toEqual({
		status: null,
		error: "Could not connect: Connection refused",
	});
});
