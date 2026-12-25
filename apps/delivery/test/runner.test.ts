import { describe, expect, setDefaultTimeout, test } from "bun:test";

import { BACKUP_AFTER } from "../src/runner";
import { broken, HANG_LIMIT, ok, START, until, World } from "./world";

setDefaultTimeout(HANG_LIMIT);

/** Alarms only fire when a test says so, as if Cloudflare were very late. */
async function worldWith(events: number, answer = ok) {
	const world = new World();
	world.addApp("orders", answer);
	world.addEvents(events);
	await world.sweep();
	return world;
}

describe("without any alarm firing", () => {
	test("an event is sent as soon as it arrives", async () => {
		const world = await worldWith(1);
		await world.runner("orders").start();
		expect(world.count("orders", "delivered")).toBe(1);
		expect(world.alarms.size).toBe(0);
	});

	test("a run goes on past 40 events, in batches of at most 40", async () => {
		const world = await worldWith(100);
		const runner = world.runner("orders");
		await runner.start();
		expect(world.count("orders", "delivered")).toBe(100);
		expect(runner.batches.sizes).toEqual([40, 40, 20]);
	});

	test("an overdue alarm doesn't hold up a new event", async () => {
		const world = await worldWith(1);
		world.alarms.set("orders", START - 13_000);
		await world.runner("orders").start();
		expect(world.count("orders", "delivered")).toBe(1);
	});
});

describe("one run at a time", () => {
	test("when an event and the alarm start together", async () => {
		let mostClaimed = 0;
		const world = await worldWith(100, (r) => {
			mostClaimed = Math.max(mostClaimed, world.claimed("orders"));
			return ok(r);
		});
		const runner = world.runner("orders");
		world.alarms.set("orders", START);
		await Promise.all([
			runner.start(),
			world.fireAlarm("orders", runner),
			runner.start(),
		]);
		await until(() => runner.batches.open === 0);
		expect(world.count("orders", "delivered")).toBe(100);
		expect(world.requests).toHaveLength(100);
		expect(runner.batches.mostOpen).toBe(1);
		expect(mostClaimed).toBe(6);
	});

	test("when the alarm fires in the middle of a run", async () => {
		const world = new World();
		const slow = Promise.withResolvers<void>();
		world.addApp("orders", (r) => slow.promise.then(() => ok(r)));
		world.addEvents(10);
		await world.sweep();
		const runner = world.runner("orders");
		const run = runner.start();
		await until(() => world.requests.length === 6);
		await world.fireAlarm("orders", runner);
		slow.resolve();
		await run;
		expect(world.requests).toHaveLength(10);
		expect(runner.batches.mostOpen).toBe(1);
	});

	test("an event that arrives while a run is ending is still sent", async () => {
		// Each step is one possible moment for the event to arrive.
		for (let moment = 1; ; moment++) {
			const world = await worldWith(1);
			const runner = world.runner("orders");
			let calls = 0;
			let late: Promise<void> | undefined;
			for (const name of ["getAlarm", "setAlarm", "deleteAlarm"] as const) {
				const real = runner.alarm[name] as (time: number) => Promise<never>;
				runner.alarm[name] = async (time?: number) => {
					const result = await real(time ?? 0);
					if (++calls === moment) {
						world.addEvent("late");
						await world.sweep();
						late = runner.start();
					}
					return result;
				};
			}
			await runner.start();
			if (!late) {
				expect(moment).toBeGreaterThan(3);
				return;
			}
			await late;
			expect([moment, world.count("orders", "delivered")]).toEqual([moment, 2]);
			expect(runner.batches.mostOpen).toBe(1);
		}
	});
});

describe("the alarm is a backup", () => {
	test("a crash before it fires leaves one that finishes the work alone", async () => {
		const world = await worldWith(8);
		// Crash on the first reply: everything is claimed and nothing is saved.
		world.setAnswer("orders", () => {
			world.crashed = true;
			throw new Error("Crashed");
		});
		await world
			.runner("orders")
			.start()
			.catch(() => {});
		expect(world.count("orders", "delivered")).toBe(0);
		expect(world.alarms.get("orders")).toBe(START + BACKUP_AFTER);

		world.crashed = false;
		world.setAnswer("orders", ok);
		while (world.alarms.has("orders")) await world.fireAlarm("orders");
		expect(world.count("orders", "delivered")).toBe(8);
	});

	test("it is set for the next retry when an app fails", async () => {
		const world = await worldWith(1, broken);
		await world.runner("orders").start();
		expect(world.alarms.get("orders")).toBe(START + 10_000);
	});

	test("it restarts a run that hit an error, and the runner isn't stuck", async () => {
		const world = await worldWith(1);
		const runner = world.runner("orders");
		// SQLite can't rename a table while these name its columns.
		world.sqlite.run("DROP INDEX apps_failing");
		world.sqlite.run("DROP INDEX apps_test_mode_changed");
		world.sqlite.run("ALTER TABLE apps RENAME TO hidden");
		await runner.start();
		expect(world.alarms.get("orders")).toBe(START + BACKUP_AFTER);
		world.sqlite.run("ALTER TABLE hidden RENAME TO apps");
		await world.fireAlarm("orders", runner);
		expect(world.count("orders", "delivered")).toBe(1);
	});
});
