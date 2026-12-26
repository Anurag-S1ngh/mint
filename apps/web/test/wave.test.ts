import { describe, expect, test } from "bun:test";

import {
	type Bar,
	follow,
	LONGEST,
	LONGEST_ENTER,
	show,
	still,
} from "../src/lib/wave";

const bar = (id: number, fill: Bar["fill"], isDown = false): Bar => ({
	id: String(id),
	fill,
	isDown,
});
const row = (count: number, fill: Bar["fill"], isDown = false) =>
	Array.from({ length: count }, (_, id) => bar(id, fill, isDown));

const down = still(row(10, "waiting", true));
const first = [bar(0, "delivered"), ...row(10, "waiting").slice(1)];

describe("when an app is back", () => {
	test("the row waits for the next look, then turns from left to right", () => {
		const held = follow(down, first, true);
		expect(held.isHeld).toBe(true);
		expect(held.shown).toBe(down.shown);

		const all = show(follow(held, row(10, "delivered"), true));
		expect(all.isHeld).toBe(false);
		expect(all.shown.every((one) => one.fill === "delivered")).toBe(true);
		expect([...all.turns.keys()]).toEqual([..."0123456789"]);
		const times = [...all.turns.values()];
		expect(times).toEqual(times.toSorted((a, b) => a - b));
		expect(new Set(times).size).toBe(10);
	});

	test("also when we hear that before any event has arrived", () => {
		const held = follow(down, row(10, "waiting"), true);
		expect(held.isHeld).toBe(true);
		expect(show(held).turns.size).toBe(0);
	});

	test("there is no wait when all have arrived already", () => {
		const all = follow(down, row(10, "delivered"), true);
		expect(all.isHeld).toBe(false);
		expect([...all.turns.keys()]).toEqual([..."0123456789"]);
	});

	test("a full row is done just as soon", () => {
		const held = follow(
			still(row(50, "waiting", true)),
			row(50, "delivered"),
			true,
		);
		const times = [...show(held).turns.values()];
		expect(times).toHaveLength(50);
		expect(Math.max(...times)).toBeLessThanOrEqual(LONGEST);
	});

	test("only what was delivered turns", () => {
		const now = [
			bar(0, "delivered"),
			bar(1, "failed"),
			bar(2, "waiting"),
			bar(3, "delivered"),
			bar(4, "unsent"),
		];
		const wave = show(follow(still(row(5, "waiting", true)), now, true));
		expect([...wave.turns.keys()]).toEqual(["0", "3"]);
		expect(wave.shown).toBe(now);
	});

	test("those that arrive later get their own turn, without a wait", () => {
		const part = show(follow(down, first, true));
		const rest = follow(part, row(10, "delivered"), true);
		expect(rest.isHeld).toBe(false);
		expect(rest.turns.get("1")).toBe(0);
		expect(rest.turns.get("9")).toBeGreaterThan(rest.turns.get("2") ?? 0);
	});

	test("nothing waits for who wants no movement", () => {
		const all = follow(down, row(10, "delivered"), false);
		expect(all.isHeld).toBe(false);
		expect(all.shown.every((one) => one.fill === "delivered")).toBe(true);
	});
});

describe("nothing turns one by one", () => {
	test("when the app was never down", () => {
		const wave = follow(still(row(10, "waiting")), row(10, "delivered"), true);
		expect(wave.isHeld).toBe(false);
		expect(wave.turns.size).toBe(0);
	});

	test("again when an app is back and nothing arrived yet", () => {
		const wentDown = follow(
			still(row(10, "waiting")),
			row(10, "waiting", true),
			true,
		);
		const back = show(follow(wentDown, row(10, "waiting"), true));
		expect(back.turns.size).toBe(0);
	});

	test("while the app stays down", () => {
		const wave = follow(down, row(12, "waiting", true), true);
		expect(wave.isHeld).toBe(false);
		expect(wave.shown).toHaveLength(12);
	});

	test("when we stop retrying", () => {
		const wave = follow(down, row(10, "failed", true), true);
		expect(wave.isHeld).toBe(false);
		expect(wave.turns.size).toBe(0);
	});
});

describe("when an app goes down", () => {
	test("what waits turns from left to right, at once and without a hold", () => {
		const now = [
			bar(0, "delivered", true),
			...row(10, "waiting", true).slice(1),
		];
		const before = [bar(0, "delivered"), ...row(10, "waiting").slice(1)];
		const wave = follow(still(before), now, true);
		expect(wave.isHeld).toBe(false);
		expect([...wave.turns.keys()]).toEqual([..."123456789"]);
		expect(wave.turns.get("1")).toBe(0);
		expect(Math.max(...wave.turns.values())).toBeLessThanOrEqual(LONGEST);
	});

	test("a later look that changes nothing leaves the turns alone", () => {
		const wave = follow(
			still(row(10, "waiting")),
			row(10, "waiting", true),
			true,
		);
		const later = follow(wave, row(10, "waiting", true), true);
		expect([...later.turns]).toEqual([...wave.turns]);
	});
});

describe("new bars", () => {
	test("those from the start are just there", () => {
		expect(still(row(10, "delivered")).enters.size).toBe(0);
	});

	test("drop in one after the other, also in an empty row", () => {
		const wave = follow(still<Bar>([]), row(10, "waiting"), true);
		const times = [...wave.enters.values()];
		expect(times).toHaveLength(10);
		expect(new Set(times).size).toBe(10);
		expect(Math.max(...times)).toBeLessThanOrEqual(LONGEST_ENTER);
	});

	test("keep their moment when more come", () => {
		const some = follow(still<Bar>([]), row(3, "waiting"), true);
		const more = follow(some, row(5, "waiting"), true);
		for (const id of "012") {
			expect(more.enters.get(id)).toBe(some.enters.get(id));
		}
		expect(more.enters.get("3")).toBe(0);
	});
});
