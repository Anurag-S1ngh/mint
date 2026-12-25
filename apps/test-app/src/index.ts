import { type Context, Hono } from "hono";

/** Longer than Mint's 10-second delivery timeout. */
const SLOW_MS = 12_000;

const app = new Hono<{ Bindings: { DB: D1Database } }>();

/** Looks the switch up every time, so the very next event follows it. */
app.post("/app/:id", async (c) => {
	const row = await c.env.DB.prepare("SELECT test_mode FROM apps WHERE id = ?")
		.bind(c.req.param("id"))
		.first<{ test_mode: "ok" | "fail" | "slow" | null }>();
	if (!row?.test_mode) return c.json({ error: "No such test app" }, 404);
	if (row.test_mode === "fail") {
		return c.json({ error: "This test app is set to fail" }, 500);
	}
	if (row.test_mode === "slow") {
		await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
	}
	return c.json(receipt(c));
});

function receipt(c: Context) {
	return { received: c.req.header("x-mint-event-id") ?? null };
}

export default app;
