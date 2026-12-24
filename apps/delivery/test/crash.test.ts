import { describe, expect, setDefaultTimeout, test } from "bun:test";

import { broken, HANG_LIMIT, ok, World } from "./world";

setDefaultTimeout(HANG_LIMIT);

const EVENTS = 8;

/**
 * Stops the process at step 1, then in a fresh world at step 2, and so on. A
 * step is each side of every database call and every request. After each crash
 * only the one-minute sweep is left to notice.
 */
async function crashEverywhere(failFirst: number) {
	let crashes = 0;
	let mostCopies = 0;
	for (let crashAt = 1; ; crashAt++) {
		const world = new World();
		let failuresLeft = failFirst;
		world.addApp("orders", (r) => (failuresLeft-- > 0 ? broken(r) : ok(r)));
		world.addEvents(EVENTS);
		await world.sweep();
		world.crashAt = crashAt;
		await world.runUntil("orders", world.now + 5 * 60_000).catch(() => {});
		if (!world.crashed) return { crashes, mostCopies };

		crashes++;
		await world.restartAndRunFor(30);
		// The message says which step lost an event.
		expect([crashAt, world.count("orders", "delivered")]).toEqual([
			crashAt,
			EVENTS,
		]);
		expect(world.received("orders").size).toBe(EVENTS);
		mostCopies = Math.max(
			mostCopies,
			world.requests.length - EVENTS - failFirst,
		);
	}
}

describe("a crash at any step loses nothing", () => {
	test("while the app is healthy", async () => {
		const { crashes, mostCopies } = await crashEverywhere(0);
		expect(crashes).toBeGreaterThan(40);
		// Only what was being sent at that moment can arrive twice.
		expect(mostCopies).toBeLessThanOrEqual(6);
	});

	test("while the app fails, is paused and recovers", async () => {
		const { crashes, mostCopies } = await crashEverywhere(9);
		expect(crashes).toBeGreaterThan(60);
		expect(mostCopies).toBeLessThanOrEqual(6);
	});
});
