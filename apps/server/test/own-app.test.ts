import { beforeEach, describe, expect, test } from "bun:test";
import { checkAddress } from "@mint/senders/address";

import { overviewOf, World } from "./world";

const ADDRESS = "https://shop.example.com/webhooks";
const HOUR = 3_600_000;

type Demo = Awaited<ReturnType<World["demo"]>>;
let world: World;
let demo: Demo;

beforeEach(async () => {
	world = new World();
	demo = await world.demo();
});

const problem = (call: Promise<unknown>) =>
	call.then(
		() => null,
		(error) => error.message as string,
	);
const add = (url = ADDRESS, name = "Shop") => demo.api.addApp({ name, url });
const lastCode = () => world.codes.at(-1)?.code ?? "";
const wrongCode = () => (lastCode() === "000000" ? "000001" : "000000");
const names = async () =>
	(await overviewOf(demo.api)).apps.map((app) => app.name);
const age = (time: number) =>
	world.sqlite.run("UPDATE new_apps SET sent_at = sent_at - ?", [time]);

describe("the address of an app", () => {
	const ours = ["https://mint.example.com", "https://intake.example.com/"];

	test.each([
		["http://shop.example.com", "https://"],
		["ftp://shop.example.com", "https://"],
		["shop.example.com/webhooks", "full address"],
		["", "full address"],
		["https://user:pass@shop.example.com", "password"],
		["https://shop.example.com:8443", "port"],
		["https://127.0.0.1/", "IP address"],
		["https://10.0.0.5/", "IP address"],
		["https://169.254.169.254/latest/meta-data", "IP address"],
		// Other ways to write 127.0.0.1.
		["https://2130706433/", "IP address"],
		["https://0x7f.1/", "IP address"],
		["https://0177.0.0.1/", "IP address"],
		["https://127.1/", "IP address"],
		["https://127.0.0.1./", "IP address"],
		["https://１２７.0.0.1/", "IP address"],
		["https://[::1]/", "IP address"],
		["https://[::ffff:10.0.0.1]/", "IP address"],
		["https://8.8.8.8/", "IP address"],
		["https://localhost/", "public internet"],
		["https://LOCALHOST./", "public internet"],
		["https://app.localhost/", "public internet"],
		["https://router/", "public internet"],
		["https://db.internal/", "public internet"],
		["https://printer.local/", "public internet"],
		["https://nas.home.arpa/", "public internet"],
		["https://mint.example.com/rpc/start", "Mint's own"],
		["https://INTAKE.example.com./in/key/test", "Mint's own"],
	])("%s is refused", (address, reason) => {
		const result = checkAddress(address, ours);
		expect("error" in result && result.error).toContain(reason);
	});

	test.each([
		["https://shop.example.com/webhooks?from=mint"],
		["https://localhost.example.com/"],
		["https://my-internal.example.com/"],
	])("%s is fine", (address) => {
		expect(checkAddress(address, ours)).toEqual({ url: address });
	});

	test("one we refuse gets no request and saves nothing", async () => {
		expect(await problem(add("https://10.0.0.5/"))).toContain("IP address");
		expect(await problem(add("https://intake.test/in/x/test"))).toContain(
			"public internet",
		);
		expect(world.codes).toEqual([]);
		expect(world.rows("SELECT * FROM new_apps")).toEqual([]);
	});
});

describe("adding an app of your own", () => {
	test("it gets no event before its code is entered, and every new one after", async () => {
		expect(await add()).toEqual({ status: 200 });
		expect(world.codes).toMatchObject([{ url: ADDRESS }]);
		await demo.api.sendSamples({ count: 2 });
		const toShop = () =>
			world.rows(
				"SELECT * FROM deliveries WHERE app_id = ?",
				world.codes[0]?.id ?? "",
			).length;
		expect(await names()).toEqual(["Orders", "Stock"]);
		expect(toShop()).toBe(0);

		await Bun.sleep(5);
		expect(await demo.api.confirmApp({ code: ` ${lastCode()} ` })).toEqual({
			added: true,
		});
		expect(await names()).toEqual(["Orders", "Stock", "Shop"]);
		await Bun.sleep(5);
		await demo.api.sendSamples({ count: 1 });
		// Not the two from before: she can send those herself.
		expect(toShop()).toBe(1);

		const { ownApps, newApp } = await demo.api.setup({});
		expect(newApp).toBeNull();
		// Events are signed with the secret she saw while adding it.
		expect(ownApps).toMatchObject([
			{ name: "Shop", url: ADDRESS, secret: world.codes[0]?.secret },
		]);
	});

	test("the answer never holds the code, or anything the app replied", async () => {
		const reply = await add();
		const seen = JSON.stringify([
			reply,
			await demo.api.setup({}),
			await overviewOf(demo.api),
		]);
		expect(seen).not.toContain(lastCode());
	});

	test("a wrong code adds nothing, and after 5 even the right one is refused", async () => {
		await add();
		for (let i = 0; i < 5; i++) {
			expect(await problem(demo.api.confirmApp({ code: wrongCode() }))).toBe(
				"This isn't the code we sent.",
			);
		}
		const right = demo.api.confirmApp({ code: lastCode() });
		expect(await problem(right)).toContain("doesn't work any more");
		expect(await names()).toHaveLength(2);

		// A new code is the way out.
		await add();
		await demo.api.confirmApp({ code: lastCode() });
		expect(await names()).toHaveLength(3);
	});

	test("a code stops working after half an hour, when used, and when replaced", async () => {
		await add();
		age(HOUR / 2);
		expect(await problem(demo.api.confirmApp({ code: lastCode() }))).toContain(
			"doesn't work any more",
		);
		await add();
		const old = lastCode();
		await add("https://other.example.com/");
		if (old !== lastCode()) {
			expect(await problem(demo.api.confirmApp({ code: old }))).toContain(
				"isn't the code",
			);
		}
		await demo.api.confirmApp({ code: lastCode() });
		const again = demo.api.confirmApp({ code: lastCode() });
		expect(await problem(again)).toContain("doesn't work any more");
		expect(await names()).toHaveLength(3);
	});

	test("asking again keeps the secret, but not for another address", async () => {
		await add();
		await add();
		await add("https://other.example.com/");
		const [first, second, other] = world.codes.map((sent) => sent.secret);
		expect(second).toBe(first as string);
		expect(other).not.toBe(first);
	});

	test("an app we can't reach waits for no code", async () => {
		world.codeReply = { status: null, error: "No reply within 10 seconds" };
		expect(await problem(add())).toBe(
			"We couldn't send the code. No reply within 10 seconds.",
		);
		expect((await demo.api.setup({})).newApp).toBeNull();
		const guess = demo.api.confirmApp({ code: lastCode() });
		expect(await problem(guess)).toContain("doesn't work any more");
	});

	test("Cloudflare's own 530 isn't taken for the app's answer", async () => {
		world.codeReply = { status: 530, error: null };
		expect(await problem(add())).toBe(
			"We couldn't reach this address. Check it and try again.",
		);
		expect((await demo.api.setup({})).newApp).toBeNull();
		const guess = demo.api.confirmApp({ code: lastCode() });
		expect(await problem(guess)).toContain("doesn't work any more");
	});

	test("10 codes a day and 2 apps are the most", async () => {
		for (let i = 0; i < 10; i++) await add();
		expect(await problem(add())).toContain("10 codes a day");
		expect(world.codes).toHaveLength(10);
		world.sqlite.run("UPDATE new_apps SET day = '2000-01-01'");
		for (let i = 0; i < 2; i++) {
			await add();
			await demo.api.confirmApp({ code: lastCode() });
		}
		expect(await problem(add())).toContain("can have 2 apps");
		expect(world.codes).toHaveLength(12);
	});

	test("it can't choose unsigned test events", async () => {
		await add();
		await demo.api.confirmApp({ code: lastCode() });
		const { ownApps } = await demo.api.setup({});
		const app = ownApps[0]?.id ?? "";
		const choose = demo.api.chooseSender({ app, sender: "test", on: true });
		expect(await problem(choose)).toBe("Not found.");
	});
});

describe("removing an app of your own", () => {
	const own = async () => {
		await add();
		await demo.api.confirmApp({ code: lastCode() });
		await Bun.sleep(5);
		return (await demo.api.setup({})).ownApps[0]?.id ?? "";
	};

	test("stops what waits, and keeps every past event, try and outage", async () => {
		const app = await own();
		const { saved } = await demo.api.sendSamples({ count: 3 });
		const [first = "", second = "", third = ""] = saved;
		world.sqlite.run(
			`UPDATE deliveries SET status = 'delivered', delivered_at = 5
			WHERE app_id = ? AND event_id = ?`,
			[app, first],
		);
		world.sqlite.run(
			"INSERT INTO attempts (event_id, app_id, number, started_at) VALUES (?, ?, 1, 1)",
			[first, app],
		);
		world.sqlite.run("UPDATE apps SET failing_since = 1 WHERE id = ?", [app]);
		world.sqlite.run(
			"INSERT INTO outages (id, app_id, kind, started_at) VALUES ('o', ?, 'app_down', 1)",
			[app],
		);
		world.sqlite.run(
			`INSERT INTO alerts (id, outage_id, app_id, kind, text, created_at, next_try_at)
			VALUES ('a', 'o', ?, 'failing', '', 1, 1)`,
			[app],
		);
		// One it got before is asked for again, and still queued.
		const choice = { events: [first], apps: [app] };
		await demo.api.startReplay({
			id: crypto.randomUUID(),
			choice,
			expected: 1,
		});
		const others = () =>
			world.rows("SELECT * FROM deliveries WHERE app_id <> ?", app);
		const before = others();
		const tries = world.rows("SELECT * FROM attempts");

		expect(await demo.api.removeApp({ app })).toEqual({ removed: true });

		// The one-minute check has nothing left to do for it.
		const { sweep } = await import("../../delivery/src/sweep");
		expect(await sweep(world.db, Date.now())).not.toContain(app);
		expect(others()).toEqual(before);
		expect(world.rows("SELECT * FROM attempts")).toEqual(tries);

		const overview = await overviewOf(demo.api);
		expect(overview.apps.map((one) => one.name)).toEqual(["Orders", "Stock"]);
		expect(overview.removedApps).toEqual([{ id: app, name: "Shop" }]);
		expect((await demo.api.setup({})).ownApps).toEqual([]);
		const status = async (id: string) =>
			(await demo.api.event({ id })).deliveries.find(
				(one) => one.app_id === app,
			)?.status;
		expect(await status(first)).toBe("delivered");
		expect(await status(second)).toBe("removed");
		expect(await demo.api.events({ app })).toHaveLength(3);
		expect(await demo.api.events({ status: "needs_you" })).toEqual([]);
		const report = await demo.api.outage({ id: "o" });
		expect(report).toMatchObject({ app: "Shop", removed: 2, needs_you: 0 });
		expect(report.settled_at).not.toBeNull();
		expect(report.rows.map((row) => row.id).sort()).toEqual(
			[second, third].sort(),
		);
	});

	test("it gets nothing new, not even when asked for", async () => {
		const app = await own();
		const { saved } = await demo.api.sendSamples({ count: 1 });
		await demo.api.removeApp({ app });
		const rows = () =>
			world.rows("SELECT * FROM deliveries WHERE app_id = ?", app);
		const before = rows();
		await demo.api.sendSamples({ count: 1 });
		expect(rows()).toEqual(before);
		const choose = demo.api.chooseSender({ app, sender: "stripe", on: true });
		expect(await problem(choose)).toBe("Not found.");
		const choice = { events: saved, apps: [app] };
		expect((await demo.api.previewReplay({ choice })).total).toBe(0);
		expect(await problem(demo.api.removeApp({ app }))).toBe("Not found.");
	});

	test("it makes room for another, and the same address can come back", async () => {
		const first = await own();
		await own();
		expect(await problem(add())).toContain("can have 2 apps");
		await demo.api.removeApp({ app: first });
		const again = await own();
		expect(again).not.toBe(first);
		expect(await names()).toEqual(["Orders", "Stock", "Shop", "Shop"]);
	});

	test("a test app stays", async () => {
		const remove = demo.api.removeApp({ app: demo.app.id });
		expect(await problem(remove)).toBe("Not found.");
		expect(await names()).toHaveLength(2);
	});
});
