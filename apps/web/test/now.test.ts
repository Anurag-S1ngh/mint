import { describe, expect, test } from "bun:test";

import { ago } from "../src/lib/format";
import {
	appState,
	cardState,
	headline,
	tabNote,
	whatNeedsYou,
	whatNext,
} from "../src/lib/now";
import type { App, Overview } from "../src/lib/overview";

const NOW = 1_800_000_000_000;
const MINUTE = 60_000;

const app = (rest: Partial<App> = {}) =>
	({
		id: "orders",
		name: "Orders",
		failing_since: null,
		paused_at: null,
		next_probe_at: null,
		waiting: 0,
		needs_you: 0,
		outage: null,
		stuck: null,
		...rest,
	}) as App;
const down = (rest: Partial<App> = {}) =>
	app({ failing_since: NOW - 5 * MINUTE, paused_at: NOW - MINUTE, ...rest });
const stock = (rest: Partial<App> = {}) =>
	app({ id: "stock", name: "Stock", ...rest });

const overview = (...apps: App[]) =>
	({ apps, stripe: { held: 0 }, waits: { probeEvery: MINUTE } }) as Overview;

/** Every sentence of the page that could say all is well. */
const page = (...apps: App[]) => {
	const all = overview(...apps);
	return [
		headline(all, NOW),
		...apps.map((one) => appState(one, all, NOW)),
		...apps.filter((one) => one.failing_since).map((one) => whatNext(one, all)),
	].join(" ");
};

describe("when some events need you", () => {
	const cases: [string, App[], string][] = [
		["the app works", [app({ needs_you: 10 })], "10 events need you."],
		["it is one event", [app({ needs_you: 1 })], "1 event needs you."],
		[
			"the app is down and more wait",
			[down({ needs_you: 10, waiting: 5 })],
			"Orders has been failing for 5 minutes. 10 events need you and 5 are saved and waiting.",
		],
		[
			"the app is down and nothing waits",
			[down({ needs_you: 1 })],
			"Orders has been failing for 5 minutes. 1 event needs you.",
		],
		[
			"they are at another app than the one that is down",
			[down({ waiting: 1 }), stock({ needs_you: 2 })],
			"Orders has been failing for 5 minutes. 2 events need you and 1 is saved and waiting.",
		],
		[
			"two apps are down",
			[down({ needs_you: 3, waiting: 4 }), stock(down({ name: "Stock" }))],
			"2 apps are failing. 3 events need you and 4 are saved and waiting.",
		],
	];
	for (const [name, apps, expected] of cases) {
		test(`${name}: the headline says so`, () => {
			expect(headline(overview(...apps), NOW)).toBe(expected);
		});
		test(`${name}: nothing says that all is well`, () => {
			expect(page(...apps)).not.toContain("you don't need to do anything here");
			expect(page(...apps)).not.toContain("It has everything we sent it");
		});
	}
});

test("when no event needs you, the page still says that all is well", () => {
	expect(page(app())).toBe(
		"Nothing needs you. Working. It has everything we sent it.",
	);
	expect(page(down({ waiting: 5 }))).toContain(
		"5 events are saved and waiting.",
	);
	expect(page(down({ waiting: 5 }))).toContain(
		"so you don't need to do anything here.",
	);
});

describe("the events we stopped retrying", () => {
	test("can be sent again now once the app works", () => {
		expect(whatNeedsYou(app({ needs_you: 10 }))).toBe(
			"We stopped retrying 10 events. They are saved. You can send them again now.",
		);
		expect(whatNeedsYou(app({ needs_you: 1 }))).toBe(
			"We stopped retrying 1 event. It is saved. You can send it again now.",
		);
	});

	test("need a fix first while the app is down", () => {
		expect(whatNeedsYou(down({ needs_you: 10 }))).toBe(
			"We stopped retrying 10 events. They are saved. Fix the app, then send them again.",
		);
	});

	test("need a fix first while some keep failing and others get through", () => {
		const stuck = { id: "outage" } as App["stuck"];
		expect(whatNeedsYou(app({ needs_you: 1, stuck }))).toBe(
			"We stopped retrying 1 event. It is saved. Fix the app, then send it again.",
		);
	});
});

describe("the card of an app", () => {
	const cases: [string, App, ReturnType<typeof cardState>][] = [
		["it works", app(), "Working"],
		["some wait", app({ waiting: 3 }), "Waiting"],
		["it is down and nothing waits", down(), "Waiting"],
		["it works and some need you", app({ needs_you: 1 }), "Needs you"],
		[
			"it is down and some need you",
			down({ needs_you: 1, waiting: 3 }),
			"Needs you",
		],
	];
	for (const [name, one, expected] of cases) {
		test(`says how it is doing when ${name}`, () => {
			expect(cardState(one)).toBe(expected);
		});
	}

	test("says how long ago in one unit", () => {
		expect(ago(-5)).toBe("just now");
		expect(ago(MINUTE - 1)).toBe("just now");
		expect(ago(MINUTE)).toBe("1 minute ago");
		expect(ago(119 * MINUTE)).toBe("1 hour ago");
		expect(ago(50 * 60 * MINUTE)).toBe("2 days ago");
	});
});

describe("the browser tab", () => {
	const cases: [string, App[], string][] = [
		["says nothing when all is well", [app(), stock()], ""],
		["not after one failure", [app({ failing_since: NOW, waiting: 1 })], ""],
		["says which app is down", [down(), stock()], "Orders is down · "],
		["or how many", [down(), stock({ paused_at: NOW })], "2 apps are down · "],
		[
			"starts with how many need you, also when an app is down",
			[down({ needs_you: 10 }), stock({ needs_you: 2 })],
			"(12) ",
		],
	];
	for (const [name, apps, expected] of cases) {
		test(name, () => expect(tabNote(overview(...apps))).toBe(expected));
	}
});
