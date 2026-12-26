import { expect, test } from "bun:test";

import { statusParts } from "../src/lib/status";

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
