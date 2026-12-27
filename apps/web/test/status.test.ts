import { expect, test } from "bun:test";

import { onlyAt, shortStatus, statusParts } from "../src/lib/status";

type Event = Parameters<typeof statusParts>[0];
type Status = Event["deliveries"][number]["status"];

const status = (deliveries: [Status, number][], rest: Partial<Event> = {}) =>
	statusParts(
		{
			held: 0,
			duplicate: 0,
			held_reason: null,
			deliveries: deliveries.map(([status, attempts], index) => ({
				app: ["orders", "billing"][index] ?? "",
				status,
				attempts,
			})),
			...rest,
		},
		(app) => (app === "orders" ? "Orders" : "Billing"),
	).map((part) => part.text);

test("names no app when every app got it, however many tries it took", () => {
	expect(
		status([
			["delivered", 1],
			["delivered", 5],
		]),
	).toEqual(["Delivered"]);
	expect(status([["delivered", 1]])).toEqual(["Delivered"]);
});

test("names the apps when they differ", () => {
	expect(
		status([
			["waiting", 3],
			["delivered", 1],
		]),
	).toEqual(["Billing: delivered", "Orders: waiting after 3 tries"]);
});

test("still says why an event was not sent on", () => {
	expect(status([])).toEqual(["Saved. No app wants it"]);
	expect(status([], { duplicate: 1 })).toEqual([
		"Arrived again, not sent again",
	]);
	expect(status([], { held: 1, held_reason: "signature_missing" })).toEqual([
		"Held: it has no signature",
	]);
});

test("one app's events say nothing about the others", () => {
	const at = (app: string, status: Status) => ({ app, status, attempts: 1 });
	const base = { held: 0, duplicate: 0, held_reason: null };
	const seen = onlyAt(
		[
			{
				...base,
				deliveries: [at("orders", "waiting"), at("stock", "delivered")],
			},
			{ ...base, deliveries: [at("orders", "waiting")] },
			{ ...base, held: 1, deliveries: [] },
		],
		"stock",
	);
	expect(seen.map((event) => event.deliveries)).toEqual([
		[at("stock", "delivered")],
		[],
	]);
	const [first] = seen;
	const [part] = first ? shortStatus(first, () => "Stock", true) : [];
	expect(part).toMatchObject({ name: "Stock", text: "delivered" });
});

test("in short: the worst first, and one word when it is all the same", () => {
	const short = (statuses: Status[], rest = {}) =>
		shortStatus(
			{
				held: 0,
				duplicate: 0,
				deliveries: statuses.map((status, index) => ({
					app: ["C", "B", "A"][index] ?? "",
					status,
					attempts: 9,
				})),
				...rest,
			},
			(app) => app,
		).map(({ name, text }) => (name ? `${name} ${text}` : text));
	expect(short(["delivered", "waiting", "needs_you"])).toEqual([
		"A needs you",
		"B waiting",
		"C delivered",
	]);
	expect(short(["waiting", "waiting", "delivered"])).toEqual([
		"B waiting",
		"C waiting",
		"A delivered",
	]);
	expect(short(["delivered", "delivered"])).toEqual(["delivered"]);
	expect(short([], { held: 1 })).toEqual(["held"]);
	expect(short([])).toEqual(["no app wants it"]);
});
