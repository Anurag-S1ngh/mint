import { Database } from "bun:sqlite";
import { beforeEach, describe, expect, test } from "bun:test";
import { migrations } from "@mint/db/test/fake-d1";
import { sampleEvent } from "@mint/senders/samples";

import { overviewOf, World } from "./world";

/** What the different kinds have. */
type Sample = {
	amount_total?: number;
	currency: string;
	metadata: { order_id?: string };
	customer_details?: Person;
	billing_details?: Person;
};
type Person = { name: string | null; email: string | null } | null;
type Demo = Awaited<ReturnType<World["demo"]>>;
let world: World;
let demo: Demo;
let testPath: string;

beforeEach(async () => {
	world = new World();
	demo = await world.demo();
	testPath = new URL(demo.overview.testAddress ?? "").pathname;
});

async function post(body?: string, path = testPath) {
	const reply = await world.post(path, { method: "POST", body });
	const answer = (await reply.json()) as {
		id: string;
		status?: string;
		error?: string;
	};
	return { code: reply.status, ...answer };
}

const order = (
	id: string,
	object: object,
	type = "checkout.session.completed",
) => JSON.stringify({ id, type, data: { object } });
const paidBy = (name: string | null, email: string | null, amount = 1000) => ({
	payment_status: "paid",
	amount_total: amount,
	currency: "eur",
	customer_details: { name, email },
});

describe("the test address", () => {
	test("takes any JSON object without a signature, for both test apps", async () => {
		const { code, id, status } = await post('{"hello":"there"}');
		expect([code, status]).toEqual([200, "accepted"]);
		const event = await demo.api.event({ id });
		expect(event.body).toBe('{"hello":"there"}');
		expect(event.test).toBe(1);
		expect(event.deliveries).toHaveLength(2);
	});

	test("makes up an order when there is no body, another one each time", async () => {
		const [a, b] = [await post(), await post()];
		const bodies = await Promise.all(
			[a, b].map(async ({ id }) => (await demo.api.event({ id })).body),
		);
		expect(JSON.parse(bodies[0] ?? "").data.object.object).toBeString();
		expect(bodies[0]).not.toBe(bodies[1]);
	});

	test("counts the same ID once, and one without an ID every time", async () => {
		expect((await post('{"id":"evt_1"}')).status).toBe("accepted");
		expect((await post('{"id":"evt_1"}')).status).toBe("duplicate");
		expect((await post('{"a":1}')).status).toBe("accepted");
		expect((await post('{"a":1}')).status).toBe("accepted");
		expect(await demo.api.events({})).toHaveLength(3);
	});

	test("says what is wrong with anything else and saves nothing", async () => {
		for (const body of ["not json", "[1]", '"text"', "null", "7"]) {
			const { code, error } = await post(body);
			expect([code, error]).toEqual([400, expect.stringContaining("Send a")]);
		}
		expect(await demo.api.events({})).toEqual([]);
	});

	test("can't pass for Stripe's address, or the other way round", async () => {
		const asStripe = testPath.replace(/test$/, "stripe");
		const asTest = demo.path.replace(/stripe$/, "test");
		expect((await post("{}", asStripe)).code).toBe(404);
		expect((await post("{}", asTest)).code).toBe(404);
		// A made-up event can't block the real one with the same ID either.
		await post('{"id":"evt_real"}');
		expect((await post('{"id":"evt_real"}', demo.path)).status).toBe("held");
	});

	test("counts towards the day's limit", async () => {
		await post();
		expect((await overviewOf(demo.api)).today.events).toBe(1);
	});

	test("its events are never sent to an app that isn't a test app", async () => {
		const { id } = await post();
		world.sqlite.run("UPDATE apps SET test_mode = NULL WHERE id = ?", [
			demo.app.id,
		]);
		const choice = { apps: demo.overview.apps.map((a) => a.id), events: [id] };
		world.sqlite.run("UPDATE deliveries SET status = 'delivered'");
		const { apps } = await demo.api.previewReplay({ choice });
		const own = apps.find((app) => app.app === demo.app.id);
		expect(own).toMatchObject({ neverDelivered: 0, deliveredBefore: 0 });
		expect(apps.find((app) => app !== own)?.neverDelivered).toBe(1);
	});
});

test("a sandbox from before the test address gets one", () => {
	const all = migrations();
	const at = all.findIndex((sql) => sql.includes("'test_'"));
	const old = new Database(":memory:");
	for (const sql of all.slice(0, at)) old.run(sql);
	old.run(
		"INSERT INTO sandboxes (id, kind, created_at, last_used_at) VALUES ('d', 'demo', 1, 1)",
	);
	old.run(
		`INSERT INTO apps (id, sandbox_id, name, url, secret, added_at, test_mode)
		VALUES ('a', 'd', 'A', '', '', 1, 'ok')`,
	);
	for (const sql of all.slice(at)) old.run(sql);
	expect(
		old
			.query("SELECT source, sandbox_id, kind FROM senders WHERE kind = 'test'")
			.all(),
	).toEqual([{ source: "test_d", sandbox_id: "d", kind: "test" }]);
	expect(old.query("SELECT source, app_id FROM app_sources").all()).toEqual([
		{ source: "test_d", app_id: "a" },
	]);
});

describe("finding events", () => {
	const ids = async (search: Parameters<Demo["api"]["events"]>[0]) =>
		(await demo.api.events(search)).map((event) => event.event_id);

	beforeEach(async () => {
		await post(order("evt_a", { ...paidBy("Zoë Martin", "zoe@example.com") }));
		await post(
			order("evt_b", {
				...paidBy(null, "li@example.com"),
				client_reference_id: "order_77",
			}),
		);
		await post('{"id":"evt_c","type":"100%_odd"}');
		await post("{}", demo.path);
	});

	test("by customer, email, order or ID", async () => {
		expect(await ids({ text: "zoë" })).toEqual(["evt_a"]);
		expect(await ids({ text: "LI@example" })).toEqual(["evt_b"]);
		expect(await ids({ text: "order_77" })).toEqual(["evt_b"]);
		expect(await ids({ text: "evt_c" })).toEqual(["evt_c"]);
		expect(await ids({ text: "nobody" })).toEqual([]);
	});

	test("what is typed is never a pattern", async () => {
		expect(await ids({ text: "%" })).toEqual([]);
		expect(await ids({ text: "evt.a" })).toEqual([]);
		// "_" would match any letter.
		expect(await ids({ text: "e_t" })).toEqual([]);
		expect(await ids({ text: "\\" })).toEqual([]);
		expect(await ids({ text: "'; DROP TABLE events" })).toEqual([]);
	});

	test("by app and status, together", async () => {
		const [orders, stock] = demo.overview.apps.map((app) => app.id);
		world.sqlite.run(
			`UPDATE deliveries SET status = 'needs_you' WHERE app_id = ?
				AND event_id = (SELECT id FROM events WHERE event_id = 'evt_a')`,
			[orders ?? ""],
		);
		expect(await ids({ status: "needs_you" })).toEqual(["evt_a"]);
		expect(await ids({ status: "needs_you", app: orders })).toEqual(["evt_a"]);
		expect(await ids({ status: "needs_you", app: stock })).toEqual([]);
		expect(await ids({ app: stock })).toHaveLength(3);
		world.sqlite.run(
			`UPDATE deliveries SET status = 'delivered' WHERE app_id = ?
				AND event_id = (SELECT id FROM events WHERE event_id = 'evt_b')`,
			[stock ?? ""],
		);
		// It still waits for Orders, but no longer for Stock.
		const waiting = { status: "waiting", app: stock } as const;
		expect((await ids(waiting)).sort()).toEqual(["evt_a", "evt_c"]);
		expect(await demo.api.eventIds(waiting)).toHaveLength(2);
		expect(await ids({ status: "delivered", app: stock })).toEqual(["evt_b"]);
		expect(await ids({ status: "delivered", app: orders })).toEqual([]);
		expect(await ids({ status: "held" })).toHaveLength(1);
		expect(await ids({ status: "waiting", text: "li@" })).toEqual(["evt_b"]);
	});

	test("by time, and what can be sent again leaves out held ones", async () => {
		world.sqlite.run(
			"UPDATE events SET received_at = 5 WHERE event_id = 'evt_a'",
		);
		expect(await ids({ to: 6 })).toEqual(["evt_a"]);
		expect(await ids({ from: 6 })).toHaveLength(3);
		expect(await demo.api.events({})).toHaveLength(4);
		expect(await demo.api.eventIds({})).toHaveLength(3);
	});
});

test("pages through both addresses, newest first, without gaps or repeats", async () => {
	for (let i = 0; i < 6; i++) {
		await Promise.all(Array.from({ length: 10 }, () => post()));
		await demo.api.sendSamples({ count: 10 });
	}
	// Many at the same moment, which is where paging goes wrong.
	world.sqlite.run("UPDATE events SET received_at = received_at / 1000 * 1000");
	const seen: { id: string; received_at: number }[] = [];
	for (;;) {
		const after = seen.at(-1);
		const page = await demo.api.events(after ? { after } : {});
		seen.push(...page);
		if (page.length < 50) break;
	}
	expect(new Set(seen.map((event) => event.id)).size).toBe(120);
	expect(seen).toHaveLength(120);
	const times = seen.map((event) => event.received_at);
	expect(times).toEqual([...times].sort((a, b) => b - a));
});

describe("what an event says about the customer", () => {
	const read = async (body: string) =>
		demo.api.event({ id: (await post(body)).id });

	test("is found in different kinds of events", async () => {
		expect(
			await read(
				order(
					"evt_r",
					{
						amount: 900,
						amount_refunded: 300,
						currency: "usd",
						billing_details: { name: "Li", email: null },
						metadata: { order_id: "order_5" },
					},
					"charge.refunded",
				),
			),
		).toMatchObject({
			name: "Li",
			email: null,
			amount: 300,
			currency: "usd",
			order_number: "order_5",
		});
	});

	test("is empty, and nothing breaks, when it says nothing", async () => {
		const nothing = {
			name: null,
			email: null,
			amount: null,
			order_number: null,
		};
		for (const body of [
			"{}",
			'{"data":7}',
			'{"data":{"object":[1]}}',
			'{"data":{"object":{"customer_details":null}}}',
		]) {
			expect(await read(body)).toMatchObject(nothing);
		}
		// Bytes that aren't text, as a held event.
		await world.post(demo.path, {
			method: "POST",
			body: new Uint8Array([255, 254, 0]),
		});
		expect((await demo.api.events({}))[0]).toMatchObject(nothing);
	});
});

describe("the outage report", () => {
	async function down() {
		await post(order("evt_1", paidBy("Zoë", "zoe@example.com")));
		await post(order("evt_2", paidBy("Zoë M.", "ZOE@example.com")));
		await post(order("evt_3", paidBy("Li", null)));
		await post(order("evt_4", paidBy(null, null)));
		await post(order("evt_5", paidBy("Not paid", "x@y.z"), "charge.failed"));
		world.sqlite.run(
			"UPDATE apps SET failing_since = 5, paused_at = 6 WHERE id = ?",
			[demo.app.id],
		);
		world.sqlite.run(
			"INSERT INTO outages (id, app_id, kind, started_at) VALUES ('o', ?, 'app_down', 5)",
			[demo.app.id],
		);
	}

	test("shows what waits while the app is still down", async () => {
		await down();
		const [outage] = await demo.api.outages({});
		// Zoë wrote her address in two ways, and one customer has no name at all.
		expect(outage).toMatchObject({ events: 5, waiting: 5, customers: 2 });
		const report = await demo.api.outage({ id: "o" });
		expect(report.rows.map((row) => row.event_id)).toHaveLength(5);
		expect(report.rows.filter((row) => row.paid)).toHaveLength(3);
	});

	test("afterwards keeps only what it held up, what needs you first", async () => {
		await down();
		world.sqlite.run(
			`INSERT INTO outage_events
			SELECT 'o', id FROM events WHERE event_id IN ('evt_1', 'evt_3')`,
		);
		world.sqlite.run("UPDATE outages SET recovered_at = 9, settled_at = 9");
		world.sqlite.run(
			`UPDATE deliveries SET status = iif(event_id = (SELECT id FROM events
				WHERE event_id = 'evt_3'), 'needs_you', 'delivered')`,
		);
		const report = await demo.api.outage({ id: "o" });
		expect(report).toMatchObject({
			events: 2,
			delivered: 1,
			needs_you: 1,
			waiting: 0,
		});
		expect(report.rows.map((row) => row.event_id)).toEqual(["evt_3", "evt_1"]);
	});

	test("the overview says when the alert comes", async () => {
		await down();
		const [app, healthy] = (await overviewOf(demo.api)).apps;
		expect(app?.outage?.id).toBe("o");
		expect(app?.alert_at).toBe(5 + 600_000);
		expect(healthy).toMatchObject({ outage: null, alert_at: null });
	});
});

describe("trying a failing app now", () => {
	const app = () =>
		world.rows<{ next_probe_at: number }>(
			"SELECT next_probe_at FROM apps WHERE id = ?",
			demo.app.id,
		)[0];

	test("moves a paused app's next try to now", async () => {
		world.sqlite.run(
			"UPDATE apps SET failing_since = 5, paused_at = 6, next_probe_at = 9e15 WHERE id = ?",
			[demo.app.id],
		);
		world.woken.length = 0;
		expect(await demo.api.tryNow({ app: demo.app.id })).toEqual({
			tried: true,
		});
		expect(app()?.next_probe_at).toBeLessThanOrEqual(Date.now());
		expect(world.woken).toEqual([demo.app.id]);
	});

	test("tries one waiting event if it isn't paused", async () => {
		await post();
		await post();
		world.sqlite.run("UPDATE deliveries SET due_at = 9e15");
		world.sqlite.run("UPDATE apps SET failing_since = 5 WHERE id = ?", [
			demo.app.id,
		]);
		await demo.api.tryNow({ app: demo.app.id });
		const due = world.rows<{ app_id: string }>(
			"SELECT app_id FROM deliveries WHERE due_at < 9e15",
		);
		expect(due).toEqual([{ app_id: demo.app.id }]);
	});

	test("does nothing to a healthy app", async () => {
		world.woken.length = 0;
		expect(await demo.api.tryNow({ app: demo.app.id })).toEqual({
			tried: false,
		});
		expect(world.woken).toEqual([]);
	});
});

test("samples are different people and amounts, with a few messy ones", () => {
	const id = (i: number) =>
		new Bun.CryptoHasher("md5").update(String(i)).digest("hex");
	const samples = Array.from({ length: 300 }, (_, i) => sampleEvent(0, id(i)));
	const objects = samples.map(({ data }) => data.object as Sample);
	const people = objects.map(
		(o) => o.customer_details ?? o.billing_details ?? null,
	);
	const different = (list: unknown[]) => new Set(list).size;
	expect(different(people.map((p) => p?.email))).toBeGreaterThan(18);
	expect(different(objects.map((o) => o.amount_total))).toBeGreaterThan(50);
	expect(different(objects.map((o) => o.currency))).toBe(4);
	expect(different(samples.map((s) => s.type))).toBe(3);

	const sizes = samples.map((sample) => JSON.stringify(sample).length);
	expect(Math.max(...sizes)).toBeGreaterThan(20_000);
	expect(people.filter((p) => p === null).length).toBeGreaterThan(0);
	expect(people.filter((p) => p && !p.name).length).toBeGreaterThan(0);
	expect(people.some((p) => (p?.name?.length ?? 0) > 80)).toBe(true);
	expect(objects.some((o) => o.amount_total === 0)).toBe(true);
	const messy = samples.filter(
		(_, i) =>
			(sizes[i] ?? 0) > 20_000 ||
			!people[i]?.name ||
			(people[i]?.name?.length ?? 0) > 80 ||
			!objects[i]?.metadata.order_id ||
			objects[i]?.amount_total === 0,
	).length;
	expect(messy).toBeGreaterThan(25);
	expect(messy).toBeLessThan(90);
});
