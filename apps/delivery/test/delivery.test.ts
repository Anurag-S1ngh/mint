import { describe, expect, setDefaultTimeout, test } from "bun:test";
import Stripe from "stripe";

import { broken, HANG_LIMIT, MINUTE, ok, START, until, World } from "./world";

setDefaultTimeout(HANG_LIMIT);

const HOUR = 60 * MINUTE;

describe("sending", () => {
	test("sends the exact body, signed for that app, and records the reply", async () => {
		const world = new World();
		world.addApp("orders", ok);
		const text = '{"id":"evt_1","name":"Zoë 테스트"}';
		world.addEvent("e1", START, text);
		world.now = START + 3 * HOUR; // Stripe's own signature is long expired.
		await world.sweep();
		await world.runUntil("orders", world.now);

		const [request] = world.requests;
		const event = await Stripe.webhooks.constructEventAsync(
			Buffer.from(request?.body ?? []),
			request?.headers.get("stripe-signature") ?? "",
			"whsec_orders",
			undefined,
			undefined,
			world.now,
		);
		expect(event.id).toBe("evt_1");
		expect(new TextDecoder().decode(request?.body)).toBe(text);
		expect(world.count("orders", "delivered")).toBe(1);
		expect(world.attempts("e1")).toMatchObject([
			{ number: 1, http_status: 200, reply: "thanks", error: null },
		]);
	});

	test("sends a body that is not valid text byte for byte", async () => {
		const world = new World();
		world.addApp("orders", ok);
		const bytes = new Uint8Array([0, 255, 13, 10]);
		world.addEvent("e1", START, bytes);
		await world.sweep();
		await world.runUntil("orders", START);
		expect([...(world.requests[0]?.body ?? [])]).toEqual([...bytes]);
	});

	const failures: [string, () => Response, object][] = [
		["400", () => new Response("bad", { status: 400 }), { http_status: 400 }],
		["404", () => new Response("", { status: 404 }), { http_status: 404 }],
		[
			"a redirect",
			() => new Response(null, { status: 302 }),
			{ http_status: 302 },
		],
		[
			"no reply in time",
			() => {
				throw new DOMException("", "TimeoutError");
			},
			{ http_status: null, error: "No reply within 10 seconds" },
		],
		[
			"no connection",
			() => {
				throw new Error("refused");
			},
			{ http_status: null, error: "Could not connect: refused" },
		],
	];
	test.each(failures)("retries after %s", async (_, answer, recorded) => {
		const world = new World();
		world.addApp("orders", answer);
		world.addEvent("e1");
		await world.sweep();
		await world.runUntil("orders", START);
		expect(world.attempts("e1")).toMatchObject([recorded]);
		expect(world.count("orders", "waiting")).toBe(1);
	});
});

describe("retries", () => {
	test("wait 10s, 30s, 1m, 2m, 5m, then every 15m", async () => {
		const world = new World();
		world.addApp("orders", broken);
		world.addEvent("e1");
		await world.sweep();
		await world.runUntil("orders", START + HOUR);
		expect(world.secondsOf("e1")).toEqual([
			0, 10, 40, 100, 220, 520, 1420, 2320, 3220,
		]);
	});

	test("stop after 24 hours, with a last try on the deadline", async () => {
		const world = new World();
		world.addApp("orders", broken);
		world.addEvent("e1");
		await world.sweep();
		await world.runUntil("orders", START + 30 * HOUR);
		expect(world.secondsOf("e1").at(-1)).toBe(24 * 3600);
		expect(world.count("orders", "needs_you")).toBe(1);
	});

	test("one event that keeps failing never pauses the app", async () => {
		const world = new World();
		world.addApp("orders", (r) => (r.event === "bad" ? broken(r) : ok(r)));
		world.addEvent("bad");
		await world.sweep();
		await world.runUntil("orders", START + 2 * HOUR);
		expect(world.app("orders").paused_at).toBeNull();
		expect(world.app("orders").failing_since).toBe(START);
	});
});

describe("a success while other events wait", () => {
	test("retries them right away", async () => {
		const world = new World();
		world.addApp("orders", broken);
		world.addEvent("early");
		await world.sweep();
		await world.runUntil("orders", START + 10 * MINUTE); // Next try: 23m 40s.
		world.setAnswer("orders", ok);
		world.addEvent("new");
		await world.sweep();
		await world.runUntil("orders", world.now);
		expect(world.secondsOf("early").at(-1)).toBe(600);
		expect(world.count("orders", "delivered")).toBe(2);
	});

	test("but a broken event jumps the queue only once", async () => {
		const world = new World();
		world.addApp("orders", (r) => (r.event === "bad" ? broken(r) : ok(r)));
		world.addEvent("bad");
		await world.sweep();
		await world.runUntil("orders", START + 10 * MINUTE);
		const before = world.secondsOf("bad").length;
		for (let i = 0; i < 20; i++) {
			world.addEvent(`good${i}`);
			await world.sweep();
			await world.runUntil("orders", world.now + 1000);
		}
		expect(world.secondsOf("bad").length).toBe(before + 1);
		expect(world.count("orders", "delivered")).toBe(20);
	});
});

describe("an outage with 100 events", () => {
	async function outage() {
		const world = new World();
		world.addApp("orders", broken);
		world.addEvents(100);
		await world.sweep();
		await world.runUntil("orders", START + 20 * MINUTE);
		return world;
	}

	test("pauses the app and tests it once a minute with different events", async () => {
		const world = await outage();
		expect(world.app("orders").paused_at).toBe(START);
		const probes = world.requests.filter((r) => r.at > START);
		expect(probes).toHaveLength(20);
		expect(new Set(probes.map((r) => r.event)).size).toBe(20);
		expect(probes.every((r) => (r.at - START) % MINUTE === 0)).toBe(true);
	});

	test("delivers all 100 on recovery, gradually, within two minutes", async () => {
		const world = await outage();
		const atOnce: number[] = [];
		let open = 0;
		let tooMany = 0;
		const limit = () => world.app("orders").send_limit;
		world.setAnswer("orders", async () => {
			const paused = world.app("orders").paused_at !== null;
			atOnce.push(++open);
			// Everything is claimed before it is sent, so this can't miss any.
			if (world.claimed("orders") > (paused ? 1 : limit())) tooMany++;
			// No reply until every allowed request is open, up to full speed.
			if (!paused) await until(() => open >= limit() || atOnce.includes(6));
			open--;
			return new Response("ok");
		});
		await world.runUntil("orders", world.now + 2 * MINUTE);
		expect(world.count("orders", "delivered")).toBe(100);
		expect(atOnce.slice(0, 2)).toEqual([1, 1]);
		expect(Math.max(...atOnce.slice(0, 4))).toBeLessThanOrEqual(2);
		expect(Math.max(...atOnce)).toBe(6);
		expect(tooMany).toBe(0);
		expect(world.app("orders")).toMatchObject({
			paused_at: null,
			failing_since: null,
			send_limit: 6,
		});
	});

	test("one broken event can't keep the app paused", async () => {
		const world = await outage();
		world.setAnswer("orders", (r) => (r.event === "e0" ? broken(r) : ok(r)));
		await world.runUntil("orders", world.now + 3 * MINUTE);
		expect(world.count("orders", "delivered")).toBe(99);
		expect(world.app("orders").paused_at).toBeNull();
	});

	test("marks events that waited 24 hours, and delivers newer ones later", async () => {
		const world = await outage();
		await world.runUntil("orders", START + 25 * HOUR);
		expect(world.count("orders", "needs_you")).toBe(100);
		world.setAnswer("orders", ok);
		world.addEvent("new");
		await world.sweep();
		await world.runUntil("orders", world.now + 2 * MINUTE);
		expect(world.count("orders", "delivered")).toBe(1);
	});
});

test("a slow app doesn't delay a healthy one", async () => {
	const world = new World();
	const slow = Promise.withResolvers<void>();
	world.addApp("healthy", ok);
	world.addApp("slow", (r) => slow.promise.then(() => ok(r)));
	world.addEvents(10);
	await world.sweep();
	const stuck = world.sender("slow").run();
	await world.sender("healthy").run();
	expect(world.count("healthy", "delivered")).toBe(10);
	expect(world.count("slow", "delivered")).toBe(0);
	slow.resolve();
	await stuck;
	expect(world.count("slow", "delivered")).toBe(10);
});

test("a new event doesn't wait for a slow reply to an earlier one", async () => {
	const world = new World();
	const slow = Promise.withResolvers<Response>();
	world.addApp("orders", (r) => (r.event === "slow" ? slow.promise : ok(r)));
	world.addEvent("slow");
	await world.sweep();
	const sender = world.sender("orders");
	const run = sender.run();
	await until(() => world.received("orders").has("slow"));
	world.addEvent("new");
	await world.sweep();
	sender.nudge();
	// The slow reply is still open, so this only ends if the new one overtakes.
	await until(() => world.count("orders", "delivered") > 0);
	expect(world.count("orders", "delivered")).toBe(1);
	slow.resolve(new Response("ok"));
	await run;
	expect(world.count("orders", "delivered")).toBe(2);
});

describe("the one-minute sweep", () => {
	test("finds verified events with no deliveries, only if the app came first", async () => {
		const world = new World();
		world.addApp("orders", ok);
		world.addEvent("before", START - 1);
		world.addEvent("after", START + 1);
		world.addEvent("held", START + 1);
		world.sqlite.run("UPDATE events SET verified_at = NULL WHERE id = 'held'");
		world.now = START + MINUTE;
		expect(await world.sweep()).toEqual(["orders"]);
		await world.runUntil("orders", world.now);
		expect([...world.received("orders")]).toEqual(["after"]);
		expect(await world.sweep()).toEqual([]);
	});

	test("gives each app only the senders it chose, from when it chose them", async () => {
		const world = new World();
		world.addApp("orders", ok, ["stripe"]);
		world.addApp("stock", ok, ["stripe", "shopify"]);
		world.addApp("undecided", ok, []);
		world.choose("orders", "shopify", START + 10);
		world.addEvent("payment", START + 1, "{}", "stripe");
		world.addEvent("early-order", START + 9, "{}", "shopify");
		world.addEvent("later-order", START + 10, "{}", "shopify");
		world.addEvent("push", START + 11, "{}", "github");
		world.now = START + MINUTE;

		expect((await world.sweep()).sort()).toEqual(["orders", "stock"]);
		for (const app of ["orders", "stock"]) {
			await world.sender(app).run();
		}
		expect([...world.received("orders")].sort()).toEqual([
			"later-order",
			"payment",
		]);
		expect([...world.received("stock")].sort()).toEqual([
			"early-order",
			"later-order",
			"payment",
		]);
		expect(world.received("undecided").size).toBe(0);
		// The event nobody chose is settled too, not looked at every minute.
		expect(await world.sweep()).toEqual([]);
		expect(
			world.sqlite
				.query("SELECT id FROM events WHERE deliveries_created_at IS NULL")
				.all(),
		).toEqual([]);
	});

	test("gets through more events than fit in one sweep", async () => {
		const world = new World();
		world.addApp("orders", ok);
		world.addEvents(450);
		for (let i = 0; i < 3; i++) await world.sweep();
		expect(world.count("orders", "waiting")).toBe(450);
	});
});

describe("an app that is removed while an event is on its way", () => {
	// What the API does, without the parts that don't matter here.
	const remove = (world: World) => {
		world.sqlite.run("UPDATE deliveries SET status = 'needs_you'");
		world.sqlite.run("DELETE FROM app_sources");
		world.sqlite.run(
			"UPDATE apps SET removed_at = 1, failing_since = NULL, paused_at = NULL",
		);
	};

	test("keeps the good answer", async () => {
		const world = new World();
		world.addApp("orders", (request) => {
			remove(world);
			return ok(request);
		});
		world.addEvent("e1");
		await world.sweep();
		await world.runUntil("orders", START);
		expect(world.count("orders", "delivered")).toBe(1);
		expect(await world.sweep()).toEqual([]);
	});

	test("isn't tried again after a bad one, and opens no outage", async () => {
		const world = new World();
		world.addApp("orders", (request) => {
			remove(world);
			return broken(request);
		});
		world.addEvents(8);
		await world.sweep();
		await world.runUntil("orders", START + HOUR);
		const tries = world.requests.length;
		expect(tries).toBeLessThanOrEqual(8);
		expect(world.app("orders")).toMatchObject({
			failing_since: null,
			paused_at: null,
		});
		expect(world.sqlite.query("SELECT * FROM outages").all()).toEqual([]);
		world.now += HOUR;
		expect(await world.sweep()).toEqual([]);
	});
});
