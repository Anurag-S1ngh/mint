import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { asD1 } from "@mint/db/test/fake-d1";

import type { Choice } from "@mint/senders/replay";

import { problemWith, Replays } from "../src/replay";
import { broken, HANG_LIMIT, MINUTE, ok, START, World } from "./world";

setDefaultTimeout(HANG_LIMIT);

const DAY = 24 * 60;

class ReplayWorld extends World {
	readonly replays = new Replays(asD1(this.sqlite), "owner");

	/** Starts what the preview says. The sender is not woken yet. */
	async replay(choice: Choice, id = "r1") {
		const { total } = await this.replays.preview(choice, START);
		return this.replays.start(id, choice, total, this.now);
	}

	async progress(id = "r1", app = "orders") {
		const progress = await this.replays.progress(id);
		return progress?.apps.find((row) => row.app === app);
	}

	delivery(event: string, app = "orders") {
		return this.sqlite
			.query("SELECT * FROM deliveries WHERE event_id = ? AND app_id = ?")
			.get(event, app) as {
			status: string;
			delivered_at: number | null;
			created_at: number;
			attempts: number;
		};
	}

	/** How often the app got each event. */
	times(event: string, app = "orders") {
		return this.requests.filter((r) => r.app === app && r.event === event)
			.length;
	}
}

async function delivered(count: number) {
	const world = new ReplayWorld();
	world.addApp("orders", ok);
	world.addEvents(count);
	// The one-minute check adds 200 at a time.
	await world.live(Math.ceil(count / 200));
	expect(world.requests).toHaveLength(count);
	return world;
}

describe("choosing events", () => {
	test("by our ID or the sender's, always also if delivered", async () => {
		const world = await delivered(3);
		await world.replay({ events: ["e0", "evt_e1"], apps: ["orders"] });
		await world.start("orders");
		expect(["e0", "e1", "e2"].map((id) => world.times(id))).toEqual([2, 2, 1]);
	});

	test("a time range leaves out what was delivered, unless asked", async () => {
		const world = await delivered(4);
		const range = { from: START, to: START + 1, apps: ["orders"] };
		expect(await world.replays.preview(range, START)).toMatchObject({
			total: 0,
			apps: [{ neverDelivered: 0, leftOutDelivered: 4 }],
		});
		const all = { ...range, includeDelivered: true };
		expect(await world.replays.preview(all, START)).toMatchObject({
			total: 4,
			apps: [{ deliveredBefore: 4, leftOutDelivered: 0 }],
		});
		const earlier = { ...all, from: START - 1000, to: START };
		expect((await world.replays.preview(earlier, START)).total).toBe(0);
	});

	test("an outage: everything whose retries stopped", async () => {
		const world = new ReplayWorld();
		world.addApp("orders", broken);
		world.addEvents(8);
		await world.live(DAY + 30);
		expect(world.count("orders", "needs_you")).toBe(8);
		const [outage] = (await world.replays.outages()) as { id: string }[];
		expect(outage).toMatchObject({ events: 8, undelivered: 8 });
		world.setAnswer("orders", ok);
		await world.replay({ outage: outage?.id, apps: ["orders"] });
		await world.live(3);
		expect(await world.progress()).toMatchObject({ total: 8, delivered: 8 });
	});

	test("several apps, also one that never got the event", async () => {
		const world = await delivered(3);
		world.addApp("stock", ok, []);
		world.addApp("other", ok, []);
		await world.replay({
			from: START,
			to: START + 1,
			apps: ["orders", "stock"],
		});
		await world.start("orders");
		await world.start("stock");
		expect(world.received("stock").size).toBe(3);
		expect(world.received("other").size).toBe(0);
		// It had them already.
		expect(world.requests.filter((r) => r.app === "orders")).toHaveLength(3);
	});

	test("held, duplicate and waiting events are left out", async () => {
		const world = new ReplayWorld();
		world.addApp("orders", broken);
		world.addEvent("waiting");
		await world.sweep();
		world.addEvent("held");
		world.addEvent("copy");
		world.sqlite.run(
			"UPDATE events SET verified_at = NULL WHERE id IN ('held', 'copy')",
		);
		world.sqlite.run("UPDATE events SET duplicate_of = 'x' WHERE id = 'copy'");
		expect(
			await world.replays.preview(
				{
					events: ["waiting", "held", "copy"],
					apps: ["orders"],
				},
				START,
			),
		).toMatchObject({
			total: 0,
			apps: [{ leftOutWaiting: 1, leftOutHeld: 1 }],
		});
	});

	test("at most 1,000 sends", async () => {
		const world = await delivered(501);
		world.addApp("stock", ok, []);
		const choice = {
			from: START,
			to: START + 1,
			apps: ["orders", "stock"],
			includeDelivered: true,
		};
		const preview = await world.replays.preview(choice, START);
		expect(preview).toMatchObject({ total: 1002, tooMany: true });
		expect(await world.replay(choice)).toBe(false);
		expect(world.sqlite.query("SELECT 1 FROM replay_events").all()).toEqual([]);
	});

	test("says what is wrong with a choice", () => {
		const apps = ["orders"];
		const wrong: unknown[] = [
			null,
			{ apps },
			{ apps: [], events: ["e"] },
			{ apps, events: [] },
			{ apps, events: [5] },
			{ apps, events: ["e"], outage: "o" },
			{ apps, from: 5 },
			{ apps, from: 5, to: 5 },
		];
		for (const choice of wrong) {
			expect([choice, problemWith(choice as Choice)]).toEqual([
				choice,
				expect.any(String),
			]);
		}
		expect(problemWith({ apps, outage: "o" })).toBeNull();
		expect(problemWith({ apps, from: 1, to: 2 })).toBeNull();
	});
});

describe("history", () => {
	test("keeps the old tries and the first delivery time, and the same event ID", async () => {
		const world = await delivered(1);
		const first = world.delivery("e0").delivered_at;
		world.now += 60 * MINUTE;
		await world.replay({ events: ["e0"], apps: ["orders"] });
		await world.start("orders");
		expect(world.delivery("e0")).toMatchObject({
			status: "delivered",
			delivered_at: first,
			attempts: 2,
		});
		expect(world.attempts("e0")).toMatchObject([
			{ number: 1, http_status: 200, replay_id: null },
			{ number: 2, http_status: 200, replay_id: "r1" },
		]);
		const [before, again] = world.requests;
		expect(again?.event).toBe(before?.event as string);
		expect(again?.body).toEqual(before?.body as Uint8Array);
	});

	test("a later replay doesn't change what an earlier one shows", async () => {
		const world = await delivered(2);
		const choice = { events: ["e0", "e1"], apps: ["orders"] };
		await world.replay(choice);
		await world.start("orders");
		world.setAnswer("orders", broken);
		await world.replay(choice, "r2");
		await world.start("orders");
		expect(await world.progress("r1")).toMatchObject({ delivered: 2 });
		expect(await world.progress("r2")).toMatchObject({
			delivered: 0,
			trying: 2,
		});
	});

	test("gets a new 24 hours, starting with short waits", async () => {
		const world = new ReplayWorld();
		world.addApp("orders", broken);
		world.addEvent("e0");
		await world.live(DAY + 30);
		expect(world.count("orders", "needs_you")).toBe(1);
		const before = world.requests.length;
		await world.replay({ events: ["e0"], apps: ["orders"] });
		const at = world.now / 1000;
		await world.live(2);
		const waits = world.requests.slice(before).map((r) => r.at / 1000 - at);
		expect(waits.slice(0, 3)).toEqual([60, 70, 100]);
		await world.live(23 * 60);
		expect(world.count("orders", "waiting")).toBe(1);
		await world.live(90);
		expect(world.count("orders", "needs_you")).toBe(1);
		expect(await world.progress()).toMatchObject({ needsYou: 1 });
	});
});

describe("gradually", () => {
	const mostPerSecond = (world: World, from: number) => {
		const times = world.requests.map((r) => r.at).filter((at) => at >= from);
		return Math.max(
			...times.map(
				(at) => times.filter((t) => t >= at && t < at + 1000).length,
			),
		);
	};

	test("at most 5 a second, also after the one-minute check", async () => {
		const world = await delivered(400);
		world.now += MINUTE;
		const from = world.now;
		await world.replay({
			from: START,
			to: START + 1,
			apps: ["orders"],
			includeDelivered: true,
		});
		await world.start("orders");
		await world.live(2);
		expect(await world.progress()).toMatchObject({ delivered: 400 });
		expect(world.requests).toHaveLength(800);
		expect(mostPerSecond(world, from)).toBe(5);
		const last = Math.max(...world.requests.map((r) => r.at));
		expect((last - from) / 1000).toBe(79);
	});

	test("two senders at once still share one pace", async () => {
		const world = await delivered(50);
		world.now += MINUTE;
		await world.replay({
			from: START,
			to: START + 1,
			apps: ["orders"],
			includeDelivered: true,
		});
		await Promise.all([
			world.sender("orders").run(),
			world.sender("orders").run(),
		]);
		const groups = world.sqlite
			.query(
				`SELECT started_at AS at, count(*) AS events FROM replay_events
				WHERE status = 'started' GROUP BY 1 ORDER BY 1`,
			)
			.all() as { at: number; events: number }[];
		expect(groups.length).toBeGreaterThan(3);
		for (const [i, { at, events }] of groups.entries()) {
			expect(events).toBeLessThanOrEqual(5);
			expect(at - (groups[i - 1]?.at ?? 0)).toBeGreaterThanOrEqual(1000);
		}
	});

	test("new events go first", async () => {
		const world = await delivered(50);
		world.now += MINUTE;
		await world.replay({
			from: START,
			to: START + 1,
			apps: ["orders"],
			includeDelivered: true,
		});
		for (let i = 0; i < 100; i++) world.addEvent(`new${i}`);
		await world.sweep();
		const before = world.requests.length;
		await world.start("orders");
		const order = world.requests.slice(before).map((r) => r.event);
		expect(order.slice(0, 100).every((id) => id.startsWith("new"))).toBe(true);
		expect(order).toHaveLength(150);
	});
});

describe("when the app is down", () => {
	test("the replay waits, and goes on gradually when it is back", async () => {
		const world = await delivered(60);
		await world.live(5);
		world.setAnswer("orders", broken);
		await world.replay({
			from: START,
			to: START + 1,
			apps: ["orders"],
			includeDelivered: true,
		});
		const before = world.requests.length;
		await world.live(12);
		// The first five, their retries until the pause, then one test a minute.
		expect(world.requests.length - before).toBeLessThan(30);
		expect(world.app("orders").paused_at).not.toBeNull();
		expect(world.posts[0]?.text).toStartWith("orders has been failing for");
		world.setAnswer("orders", ok);
		const from = world.now;
		await world.live(3);
		expect(await world.progress()).toMatchObject({ delivered: 60, queued: 0 });
		const seconds = world.requests.filter((r) => r.at > from).map((r) => r.at);
		expect(Math.max(...seconds) - Math.min(...seconds)).toBeGreaterThan(9000);
	});

	test("it wakes up an app whose events had all stopped", async () => {
		const world = new ReplayWorld();
		world.addApp("orders", broken);
		world.addEvents(6);
		await world.live(DAY + 30);
		expect(world.app("orders").paused_at).not.toBeNull();
		expect(world.count("orders", "waiting")).toBe(0);
		world.setAnswer("orders", ok);
		await world.live(5);
		expect(world.app("orders").paused_at).not.toBeNull();
		await world.replay({ from: START, to: START + 1, apps: ["orders"] });
		await world.live(3);
		expect(world.app("orders").paused_at).toBeNull();
		expect(world.count("orders", "delivered")).toBe(6);
	});

	test("a paused app with only replayed events gets its next test on time", async () => {
		const world = new ReplayWorld();
		world.addApp("orders", broken);
		world.addEvents(6);
		await world.live(DAY + 30);
		await world.sender("orders").run();
		await world.replay({ from: START, to: START + 1, apps: ["orders"] });
		const next = await world.sender("orders").run();
		expect(next).toBe(world.app("orders").next_probe_at);
		expect(next).toBeGreaterThan(world.now);
	});

	test("one failing event from an old outage counts as a new problem", async () => {
		const world = new ReplayWorld();
		world.addApp("orders", broken);
		world.addEvents(6);
		await world.live(12);
		world.setAnswer("orders", ok);
		await world.live(5);
		expect(world.posts).toHaveLength(2);
		world.setAnswer("orders", broken);
		await world.replay({ events: ["e0"], apps: ["orders"] });
		await world.live(12);
		expect(world.posts[2]?.text).toStartWith("orders has been failing for");
	});
});

describe("starting and stopping", () => {
	const choice = { events: ["e0", "e1", "e2"], apps: ["orders"] };

	test("asking twice, or from two tabs, sends once", async () => {
		const world = await delivered(3);
		const { total } = await world.replays.preview(choice, START);
		const start = (id: string) =>
			world.replays.start(id, choice, total, world.now);
		expect(await start("r1")).toBe(true);
		expect(await start("r1")).toBe(true);
		expect(await start("r2")).toBe(false);
		await world.start("orders");
		// The first is done, but it is still the same request.
		expect(await start("r1")).toBe(true);
		await world.start("orders");
		expect(world.requests).toHaveLength(6);
	});

	test("nothing starts if it changed since the preview", async () => {
		const world = await delivered(3);
		expect(await world.replays.start("r1", choice, 2, world.now)).toBe(false);
		expect(await world.replays.progress("r1")).toBeNull();
	});

	test("stopping leaves the rest exactly as it was", async () => {
		const world = await delivered(40);
		world.now += MINUTE;
		const all = () =>
			world.sqlite.query("SELECT * FROM deliveries ORDER BY event_id").all();
		const before = all();
		await world.replay({
			from: START,
			to: START + 1,
			apps: ["orders"],
			includeDelivered: true,
		});
		expect(all()).toEqual(before);
		await world.sender("orders").run();
		await world.replays.stop("r1", world.now);
		await world.live(3);
		const progress = await world.progress();
		expect(progress).toMatchObject({ queued: 0, total: 40 });
		expect(world.requests).toHaveLength(40 + (progress?.delivered ?? 0));
	});

	test("stopping halfway", async () => {
		const world = await delivered(100);
		world.setAnswer("orders", (r) => {
			if (world.requests.length === 130) world.replays.stop("r1", world.now);
			return ok(r);
		});
		await world.replay({
			from: START,
			to: START + 1,
			apps: ["orders"],
			includeDelivered: true,
		});
		await world.live(3);
		const progress = await world.progress();
		expect(progress?.cancelled).toBeGreaterThan(60);
		expect(progress?.delivered).toBe(100 - (progress?.cancelled ?? 0));
	});
});

test("a crash at any step loses no event and keeps the history", async () => {
	const EVENTS = 12;
	let crashes = 0;
	for (let crashAt = 1; ; crashAt++) {
		const world = await delivered(EVENTS);
		await world.replay({
			from: START,
			to: START + 1,
			apps: ["orders"],
			includeDelivered: true,
		});
		world.steps = 0;
		world.crashAt = crashAt;
		await world.start("orders").catch(() => {});
		if (!world.crashed) break;

		crashes++;
		world.crashAt = Number.POSITIVE_INFINITY;
		world.crashed = false;
		// Only the one-minute check is left to notice.
		world.alarms.clear();
		await world.live(4);
		const extra = world.requests.length - EVENTS * 2;
		expect({
			crashAt,
			progress: await world.progress(),
			// Only events being sent as it crashed can arrive twice.
			fewExtra: extra <= 5,
			firstTryKept: world.attempts("e0")[0]?.http_status,
		}).toMatchObject({
			crashAt,
			progress: { delivered: EVENTS, queued: 0, trying: 0 },
			fewExtra: true,
			firstTryKept: 200,
		});
	}
	expect(crashes).toBeGreaterThan(40);
});
