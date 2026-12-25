import { describe, expect, setDefaultTimeout, test } from "bun:test";

import { parseChannel, tryChannel } from "../src/channel";
import { broken, HANG_LIMIT, MINUTE, ok, START, World } from "./world";

setDefaultTimeout(HANG_LIMIT);

const DAY = 24 * 60;

async function down(events: number) {
	const world = new World();
	world.addApp("orders", broken);
	world.addEvents(events);
	await world.sweep();
	await world.start("orders");
	return world;
}

const texts = (world: World) => world.posts.map((post) => post.text);
const outages = (world: World) =>
	world.sqlite
		.query(
			`SELECT kind, started_at, recovered_at, settled_at IS NOT NULL AS settled,
				(SELECT count(*) FROM outage_events WHERE outage_id = outages.id) AS events
			FROM outages ORDER BY started_at, kind`,
		)
		.all() as {
		kind: string;
		started_at: number;
		recovered_at: number | null;
		settled: number;
		events: number;
	}[];

/** Answers normally except for these events. */
const okExcept =
	(...bad: string[]) =>
	(r: Parameters<typeof ok>[0]) =>
		bad.includes(r.event) ? broken(r) : ok(r);

describe("one outage", () => {
	test("alerts at 10 minutes, once more at 1 hour, then when it is back", async () => {
		const world = await down(20);
		await world.live(72);
		world.setAnswer("orders", ok);
		await world.live(10);
		expect(world.posts).toEqual([
			{
				at: 10,
				text: "orders has been failing for 10 minutes. 20 events are saved and waiting. Its last answer was error 500. We keep trying, so you don't need to resend anything.",
			},
			{
				at: 60,
				text: "orders is still down after 1 h. 20 events are saved and waiting. Its last answer was error 500. We keep trying, but retries start to stop in 23 h.",
			},
			{
				at: 73,
				text: "orders is back after 1 h 13 min. All 20 waiting events were delivered.",
			},
		]);
		expect(outages(world)).toEqual([
			{
				kind: "app_down",
				started_at: START,
				recovered_at: START + 73 * MINUTE,
				settled: 1,
				events: 20,
			},
		]);
	});

	test("saves events that arrive during it, and none from after it", async () => {
		const world = await down(5);
		await world.live(3);
		world.addEvent("during");
		await world.live(3);
		world.setAnswer("orders", ok);
		await world.live(2);
		world.addEvent("after");
		await world.live(10);
		expect(world.count("orders", "delivered")).toBe(7);
		expect(outages(world)).toMatchObject([{ events: 6, settled: 1 }]);
	});

	test("under 10 minutes it is saved, but nobody is told", async () => {
		const world = await down(8);
		await world.live(5);
		world.setAnswer("orders", ok);
		await world.live(30);
		expect(world.posts).toEqual([]);
		expect(outages(world)).toMatchObject([{ events: 8, settled: 1 }]);
	});

	test("it is saved even if nothing ran between the failure and recovery", async () => {
		const world = await down(3);
		world.now += 5 * MINUTE;
		world.setAnswer("orders", ok);
		await world.start("orders");
		expect(outages(world)).toMatchObject([
			{ started_at: START, recovered_at: START + 5 * MINUTE, events: 3 },
		]);
	});

	test("a failure that is over within a minute is not an outage", async () => {
		const world = await down(1);
		world.setAnswer("orders", ok);
		await world.live(30);
		expect(world.count("orders", "delivered")).toBe(1);
		expect(outages(world)).toEqual([]);
	});

	test("with a single event it still alerts", async () => {
		const world = await down(1);
		await world.live(11);
		expect(texts(world)).toHaveLength(1);
		expect(texts(world)[0]).toStartWith(
			"orders has been failing for 10 minutes. 1 event is saved and waiting.",
		);
	});
});

describe("when retries stop after 24 hours", () => {
	test("the events are saved with an outage that never ends", async () => {
		const world = await down(8);
		await world.live(DAY + 30);
		expect(world.count("orders", "needs_you")).toBe(8);
		expect(outages(world)).toMatchObject([
			{ recovered_at: null, settled: 0, events: 8 },
		]);
		expect(texts(world)).toHaveLength(3);
		expect(texts(world)[2]).toMatch(/^orders has been down for 24 h/);
		expect(texts(world)[2]).toEndWith("saved and need you.");
	});

	test("also when there are too few events to pause the app", async () => {
		const world = await down(2);
		await world.live(DAY + 30);
		expect(world.app("orders").paused_at).toBeNull();
		expect(world.count("orders", "needs_you")).toBe(2);
		expect(outages(world)).toMatchObject([{ kind: "app_down", events: 2 }]);
		expect(texts(world)).toHaveLength(3);
	});

	test("one alert, however many stop later, and the recovery counts them", async () => {
		const world = await down(6);
		for (let hour = 1; hour <= 6; hour++) {
			await world.live(60);
			world.addEvent(`hour${hour}`);
		}
		await world.live(DAY - 3 * 60 + 30);
		// 6 from the start and 3 from the first hours have had their 24 hours.
		expect(world.count("orders", "needs_you")).toBe(9);
		world.setAnswer("orders", ok);
		await world.live(10);
		expect(world.posts.map((post) => post.at).slice(0, 2)).toEqual([10, 60]);
		expect(texts(world)).toHaveLength(4);
		expect(texts(world)[3]).toEndWith(
			"3 of 12 events delivered. We stopped retrying 9 after 24 hours. They are saved and need you.",
		);
		expect(outages(world)).toMatchObject([{ events: 12, settled: 1 }]);
	});
});

describe("recovery", () => {
	test("after 5 minutes it says how many are still waiting", async () => {
		const world = await down(20);
		await world.live(12);
		world.setAnswer("orders", okExcept("e1", "e2", "e3"));
		await world.live(8);
		expect(world.posts[1]).toEqual({
			at: 18,
			text: "orders is back after 13 minutes. 17 of 20 events delivered. 3 still waiting, and we keep trying them.",
		});
	});

	test("failing again before the message went out continues the outage", async () => {
		const world = await down(20);
		await world.live(12);
		world.setAnswer("orders", okExcept("e1", "e2"));
		await world.live(2);
		world.setAnswer("orders", broken);
		for (let i = 0; i < 6; i++) world.addEvent(`new${i}`);
		await world.live(20);
		expect(outages(world)).toMatchObject([{ recovered_at: null, settled: 0 }]);
		expect(texts(world)).toHaveLength(1);
		world.setAnswer("orders", ok);
		await world.live(10);
		expect(texts(world)).toHaveLength(2);
		expect(texts(world)[1]).toEndWith("All 26 waiting events were delivered.");
	});

	test("failing again after the message is a new outage with its own alerts", async () => {
		const world = await down(6);
		await world.live(12);
		world.setAnswer("orders", ok);
		await world.live(3);
		world.setAnswer("orders", broken);
		for (let i = 0; i < 6; i++) world.addEvent(`new${i}`);
		await world.live(12);
		expect(texts(world).map((text) => text.slice(0, 22))).toEqual([
			"orders has been failin",
			"orders is back after 1",
			"orders has been failin",
		]);
		expect(outages(world)).toMatchObject([{ settled: 1 }, { settled: 0 }]);
	});

	test("an app that keeps going up and down doesn't flood the channel", async () => {
		const world = await down(6);
		for (let i = 0; i < 20; i++) {
			world.setAnswer("orders", i % 2 ? broken : ok);
			for (let n = 0; n < 6; n++) world.addEvent(`r${i}n${n}`);
			await world.live(4);
		}
		expect(world.posts.length).toBeLessThanOrEqual(2);
	});
});

describe("events that keep failing while others get through", () => {
	async function withBadEvents() {
		const world = new World();
		world.addApp("orders", okExcept("bad1", "bad2", "bad3"));
		for (const id of ["bad1", "bad2", "bad3", "good1", "good2"]) {
			world.addEvent(id);
			await world.sweep();
			await world.start("orders");
		}
		return world;
	}

	test("one message for all of them, and it is not an outage", async () => {
		const world = await withBadEvents();
		await world.live(60);
		expect(texts(world)).toEqual([
			"3 events for orders keep failing, but others have got through. Its last answer was error 500. They are saved, and we keep trying for 24 hours after an event arrives.",
		]);
		expect(world.posts[0]?.at).toBeLessThanOrEqual(12);
		expect(outages(world)).toMatchObject([{ kind: "stuck_events", events: 3 }]);
	});

	test("one more when their retries stop, then it is over", async () => {
		const world = await withBadEvents();
		await world.live(DAY + 30);
		expect(world.count("orders", "needs_you")).toBe(3);
		expect(texts(world)).toHaveLength(2);
		expect(texts(world)[1]).toMatch(/^We have stopped retrying \d events? for/);
		expect(outages(world)).toMatchObject([{ events: 3, settled: 1 }]);
	});
});

test("two apps down at once each get their own outage and alert", async () => {
	const world = new World();
	for (const id of ["orders", "stock", "healthy"]) {
		world.addApp(id, id === "healthy" ? ok : broken);
	}
	world.addEvents(6);
	await world.live(12, ["orders", "stock", "healthy"]);
	expect(
		texts(world)
			.map((text) => text.split(" ")[0])
			.sort(),
	).toEqual(["orders", "stock"]);
	expect(outages(world)).toHaveLength(2);
});

describe("the alert channel", () => {
	const alerts = (world: World) =>
		world.sqlite
			.query(
				"SELECT kind, sent_at, skipped_at, attempts, last_error FROM alerts ORDER BY created_at",
			)
			.all() as {
			kind: string;
			sent_at: number | null;
			skipped_at: number | null;
			attempts: number;
			last_error: string | null;
		}[];

	test("while it is down we keep trying, and send the alert once", async () => {
		const world = await down(6);
		world.channelAnswer = () => new Response("", { status: 500 });
		await world.live(14);
		expect(world.posts).toEqual([]);
		world.channelAnswer = () => new Response(null, { status: 204 });
		await world.live(10);
		expect(world.posts).toHaveLength(1);
	});

	test("it waits as long as the channel asks", async () => {
		const world = await down(6);
		let asked = 0;
		world.channelAnswer = () => {
			asked++;
			return new Response("", {
				status: 429,
				headers: { "retry-after": "1200" },
			});
		};
		await world.live(29);
		expect(asked).toBe(1);
		world.channelAnswer = () => new Response(null, { status: 204 });
		await world.live(3);
		expect(world.posts).toHaveLength(1);
	});

	test("an alert that is out of date is skipped, not sent late", async () => {
		const world = await down(6);
		world.channelAnswer = () => new Response("", { status: 500 });
		await world.live(12);
		world.setAnswer("orders", ok);
		await world.live(2);
		world.channelAnswer = () => new Response(null, { status: 204 });
		await world.live(30);
		expect(texts(world)).toHaveLength(1);
		expect(texts(world)[0]).toStartWith("orders is back");
		expect(alerts(world)[0]).toMatchObject({ kind: "failing", sent_at: null });
		expect(alerts(world)[0]?.last_error).toEndWith(
			"Outdated before it was sent",
		);
	});

	test("without one, alerts are still saved", async () => {
		const world = await down(6);
		world.channel = null;
		await world.live(12);
		expect(alerts(world)).toMatchObject([
			{ kind: "failing", sent_at: null, last_error: "No alert channel is set" },
		]);
	});

	test("a problem with alerts never stops events", async () => {
		const world = await down(6);
		world.sqlite.run(
			"CREATE TRIGGER fail BEFORE INSERT ON alerts BEGIN SELECT RAISE(ABORT, 'broken'); END",
		);
		await world.live(12);
		world.setAnswer("orders", ok);
		await world.live(3);
		expect(world.count("orders", "delivered")).toBe(6);
	});

	test("only accepts Slack and Discord addresses", () => {
		expect(parseChannel("https://hooks.slack.com/services/T/B/x")?.kind).toBe(
			"slack",
		);
		expect(parseChannel("https://discord.com/api/webhooks/1/x")?.kind).toBe(
			"discord",
		);
		for (const address of [
			undefined,
			"",
			"not an address",
			"http://hooks.slack.com/services/T/B/x",
			"https://hooks.slack.com.evil.test/services/T/B/x",
			"https://discord.com/other",
			"https://10.0.0.1/api/webhooks/1/x",
			"http://127.0.0.1/api/webhooks/1/x",
		]) {
			expect([address, parseChannel(address)]).toEqual([address, null]);
		}
	});
});

test("a crash at any step loses no alert, event or outage", async () => {
	const EVENTS = 5;
	let crashes = 0;
	for (let crashAt = 1; ; crashAt++) {
		const world = new World();
		// Long enough to alert, even if the crash delays the first try.
		world.addApp("orders", (r) =>
			r.at < START + 14 * MINUTE ? broken(r) : ok(r),
		);
		world.addEvents(EVENTS);
		world.crashAt = crashAt;
		await world.live(17).catch(() => {});
		if (!world.crashed) break;

		crashes++;
		world.crashAt = Number.POSITIVE_INFINITY;
		world.crashed = false;
		// Only the one-minute check is left to notice.
		world.alarms.clear();
		await world.live(20);

		const count = (start: string) =>
			texts(world).filter((text) => text.startsWith(start)).length;
		const failing = count("orders has been failing");
		const back = count("orders is back");
		expect({
			crashAt,
			delivered: world.count("orders", "delivered"),
			outages: outages(world).map(({ events, settled }) => [events, settled]),
			alerted: failing >= 1 && back >= 1,
			// The crash can repeat one message at most.
			repeated: failing + back <= 3,
		}).toEqual({
			crashAt,
			delivered: EVENTS,
			outages: [[EVENTS, 1]],
			alerted: true,
			repeated: true,
		});
	}
	expect(crashes).toBeGreaterThan(100);
});

test("an app remembers why it fails, until it works again", async () => {
	const world = new World();
	const reason = () =>
		(
			world.sqlite.query("SELECT last_failure AS why FROM apps").get() as {
				why: string | null;
			}
		).why;
	world.addApp("orders", broken);
	world.addEvents(6);
	await world.live(1);
	expect(reason()).toBe("500");
	// Also while it is paused, when only one event a minute is tried.
	world.setAnswer("orders", () => new Response(null, { status: 404 }));
	await world.live(2);
	expect(world.app("orders").paused_at).not.toBeNull();
	expect(reason()).toBe("404");
	world.setAnswer("orders", ok);
	await world.live(2);
	expect(reason()).toBeNull();
});

test("a new alert channel has to take a first message", async () => {
	const url = "https://hooks.slack.com/services/a/b/c";
	const posts: string[] = [];
	const answer = (status: number) => async (to: string) => {
		posts.push(to);
		return new Response(null, { status });
	};
	expect(await tryChannel(url, answer(200))).toEqual({ error: null });
	expect(posts).toEqual([url]);
	expect((await tryChannel(url, answer(404))).error).toContain("404");
	const elsewhere = await tryChannel("https://example.com/x", answer(200));
	expect(elsewhere.error).toBeString();
	expect(posts).toHaveLength(2);
});
