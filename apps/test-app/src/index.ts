import { type Context, Hono } from "hono";

/** Longer than Mint's 10-second delivery timeout. */
const SLOW_MS = 12_000;

const app = new Hono();

app.post("/ok", (c) => c.json(receipt(c)));
app.post("/fail", (c) => c.json(receipt(c), 500));
app.post("/slow", async (c) => {
	await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
	return c.json(receipt(c));
});

function receipt(c: Context) {
	return { received: c.req.header("x-mint-event-id") ?? null };
}

export default app;
