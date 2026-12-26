import { describe, expect, test } from "bun:test";
import { NEW_DEMOS } from "@mint/api/access";
import { DEMO_LIMITS, day } from "@mint/senders/limits";

import app from "../src/index";
import { networkOf } from "../src/network";
import { overviewOf, World } from "./world";

const status = (call: Promise<unknown>) =>
	call.then(
		() => 200,
		(error) => error.status,
	);

describe("starting", () => {
	test("gives two working test apps and an own Stripe address", async () => {
		const world = new World();
		const [a, b] = [await world.demo(), await world.demo()];
		expect(a.overview.apps.map((one) => [one.name, one.test_mode])).toEqual([
			["Orders", "ok"],
			["Stock", "ok"],
		]);
		expect(a.overview.stripe.address).not.toBe(b.overview.stripe.address);
		expect(a.overview.stripe.secret).not.toBe(b.overview.stripe.secret);

		const { saved, error } = await a.api.sendSamples({ count: 10 });
		expect([saved.length, error]).toEqual([10, null]);
		expect(world.rows("SELECT * FROM deliveries")).toHaveLength(20);
		expect((await overviewOf(a.api)).today.events).toBe(10);
	});

	test("only stores hashes of what opens a sandbox", async () => {
		const world = new World();
		const { api, context } = await world.demo();
		const link = await api.makeLink({});
		const stored = JSON.stringify(world.everything());
		expect(stored).not.toContain(context.key ?? "");
		expect(stored).not.toContain(link.key);
	});

	test("again in the same browser keeps the one it has", async () => {
		const world = new World();
		const { api, context } = await world.demo();
		const { key } = context;
		expect(await api.start({})).toEqual({ isNew: false });
		expect(context.key).toBe(key);
	});

	test("stops one network that keeps making demos, but not others", async () => {
		const world = new World();
		for (let i = 0; i < NEW_DEMOS.perNetwork; i++) {
			await world.browser("1.2.3.4").api.start({});
		}
		const before = world.everything();
		expect(await status(world.browser("1.2.3.4").api.start({}))).toBe(429);
		expect(world.everything()).toEqual(before);
		expect(await status(world.browser("5.6.7.8").api.start({}))).toBe(200);
		expect(JSON.stringify(world.everything())).not.toContain("1.2.3.4");
	});
});

test("no more than a set number of demos a day, whoever makes them", async () => {
	const world = new World();
	for (let i = 0; i < NEW_DEMOS.inTotal; i++) {
		world.sqlite.run(
			"INSERT INTO sandboxes (id, kind, created_at, last_used_at) VALUES (?, 'demo', ?, 1)",
			[`other-${i}`, Date.now()],
		);
	}
	expect(await status(world.browser().api.start({}))).toBe(429);
});

test("a closed sandbox opens for nobody and takes no events", async () => {
	const world = new World();
	const { api, path } = await world.demo();
	const link = await api.makeLink({});
	await api.sendSamples({ count: 1 });
	world.sqlite.run("UPDATE sandboxes SET closed_at = 1 WHERE kind = 'demo'");
	expect(await api.overview({})).toBeNull();
	expect(await status(api.events({}))).toBe(401);
	const open = world.browser().api.open({ ...link, leaveCurrent: false });
	expect(await status(open)).toBe(404);
	const reply = await world.post(path, { method: "POST", body: "{}" });
	expect(reply.status).toBe(404);
	expect(world.rows("SELECT * FROM events")).toHaveLength(1);
});

describe("the private link", () => {
	test("opens the same sandbox on another device", async () => {
		const world = new World();
		const laptop = await world.demo();
		const phone = world.browser();
		const { key } = await laptop.api.makeLink({});
		const open = { key, leaveCurrent: false };
		expect(await phone.api.open(open)).toEqual({ opened: true });
		expect(phone.context.key).not.toBe(laptop.context.key);
		expect((await overviewOf(phone.api)).apps).toEqual(laptop.overview.apps);
		// Twice adds nothing.
		const keys = world.rows("SELECT * FROM sandbox_keys").length;
		await phone.api.open(open);
		expect(world.rows("SELECT * FROM sandbox_keys")).toHaveLength(keys);
	});

	test("says when it was cut off", async () => {
		const world = new World();
		const { key } = await (await world.demo()).api.makeLink({});
		for (const cut of [key.slice(0, -1), ""]) {
			const open = world.browser().api.open({ key: cut, leaveCurrent: false });
			await expect(open).rejects.toThrow(
				"This link isn't complete. Copy the whole link and open it again.",
			);
		}
	});

	test("a new link turns off the old one, and devices stay in", async () => {
		const world = new World();
		const { api } = await world.demo();
		const phone = world.browser();
		const old = await api.makeLink({});
		await phone.api.open({ ...old, leaveCurrent: false });
		await api.makeLink({});
		const late = world.browser().api.open({ ...old, leaveCurrent: false });
		expect(await status(late)).toBe(404);
		expect(await phone.api.overview({})).not.toBeNull();
	});

	test("is not a cookie, and a cookie is not a link", async () => {
		const world = new World();
		const { api, context } = await world.demo();
		const { key } = await api.makeLink({});
		const other = world.browser();
		other.context.key = key;
		expect(await other.api.overview({})).toBeNull();
		expect(await status(other.api.events({}))).toBe(401);
		const cookie = { key: context.key ?? "", leaveCurrent: false };
		expect(await status(world.browser().api.open(cookie))).toBe(404);
	});

	test("asks before taking away the sandbox a browser already has", async () => {
		const world = new World();
		const [theirs, mine] = [await world.demo(), await world.demo()];
		const link = await theirs.api.makeLink({});
		const { key } = mine.context;
		expect(await mine.api.open({ ...link, leaveCurrent: false })).toEqual({
			opened: false,
		});
		expect(mine.context.key).toBe(key);
		await mine.api.open({ ...link, leaveCurrent: true });
		expect((await overviewOf(mine.api)).apps).toEqual(theirs.overview.apps);
	});
});

describe("limits", () => {
	const setUsage = (world: World, sandbox: string, events: number) =>
		world.sqlite.run(
			"INSERT OR REPLACE INTO usage (sandbox_id, day, events, bytes) VALUES (?, ?, ?, 0)",
			[sandbox, day(Date.now()), events],
		);
	const sandboxOf = (world: World, appId: string) =>
		world.rows<{ sandbox_id: string }>(
			"SELECT sandbox_id FROM apps WHERE id = ?",
			appId,
		)[0]?.sandbox_id ?? "";

	test("a demo stops at its daily events, says why and saves no more", async () => {
		const world = new World();
		const [full, other] = [await world.demo(), await world.demo()];
		setUsage(world, sandboxOf(world, full.app.id), DEMO_LIMITS.events - 2);
		const { saved, error } = await full.api.sendSamples({ count: 5 });
		expect(saved).toHaveLength(2);
		expect(error).toContain("500 events for today");
		expect(world.rows("SELECT * FROM events")).toHaveLength(2);
		// Fakes don't get around it.
		const fake = await world.post(full.path, { method: "POST", body: "{}" });
		expect(fake.status).toBe(429);
		expect(world.rows("SELECT * FROM events")).toHaveLength(2);
		expect((await other.api.sendSamples({ count: 5 })).saved).toHaveLength(5);
	});

	test("a demo stops at its daily bytes", async () => {
		const world = new World();
		const { path } = await world.demo();
		const body = "x".repeat(900_000);
		const statuses: number[] = [];
		for (let i = 0; i < 12; i++) {
			statuses.push((await world.post(path, { method: "POST", body })).status);
		}
		expect(statuses).toEqual([...Array(11).fill(200), 429]);
	});

	test("all demos together stop before the free plan does", async () => {
		const world = new World();
		const { api, app: one } = await world.demo();
		setUsage(world, "owner", 0);
		setUsage(world, sandboxOf(world, one.id), 80_000);
		const { saved, error } = await api.sendSamples({ count: 1 });
		expect(saved).toEqual([]);
		expect(error).toContain("free database limit");
		expect(await status(world.browser().api.start({}))).toBe(503);
	});

	test("replays have a daily limit too, counted per app", async () => {
		const world = new World();
		const demo = await world.demo();
		const { saved } = await demo.api.sendSamples({ count: 10 });
		world.sqlite.run(
			"UPDATE deliveries SET status = 'delivered', delivered_at = 1",
		);
		const apps = demo.overview.apps.map((one) => one.id);
		const again = async () => {
			const choice = { apps, events: saved };
			const { total, most, tooMany } = await demo.api.previewReplay({ choice });
			if (tooMany) return { most, tooMany };
			await demo.api.startReplay({
				id: crypto.randomUUID(),
				choice,
				expected: total,
			});
			world.sqlite.run("UPDATE replay_events SET status = 'started'");
			return { most, tooMany };
		};
		for (let i = 0; i < 25; i++) {
			expect(await again()).toEqual({ most: 500 - i * 20, tooMany: false });
		}
		expect(await again()).toEqual({ most: 0, tooMany: true });
		const forced = demo.api.startReplay({
			id: crypto.randomUUID(),
			choice: { apps, events: saved },
			expected: 20,
		});
		expect(await status(forced)).toBe(400);
	});

	test("the owner has none", async () => {
		const world = new World();
		setUsage(world, "owner", 100_000);
		const { stripeSignature } = await import("@mint/senders/samples");
		const { OWNERS_SECRET } = await import("./world");
		const body = '{"id":"evt_owner"}';
		const reply = await world.post("/in/owner-key/stripe", {
			method: "POST",
			headers: {
				"stripe-signature": await stripeSignature(
					body,
					OWNERS_SECRET,
					Date.now(),
				),
			},
			body,
		});
		expect(await reply.json()).toMatchObject({ status: "accepted" });
	});
});

describe("the switch", () => {
	test("tests a paused app right away, unless it is told to fail", async () => {
		const world = new World();
		const { api, app: one } = await world.demo();
		world.sqlite.run(
			"UPDATE apps SET paused_at = 1, next_probe_at = ? WHERE id = ?",
			[Date.now() + 60_000, one.id],
		);
		await api.setMode({ app: one.id, mode: "fail" });
		expect(world.woken).toEqual([]);
		await api.setMode({ app: one.id, mode: "ok" });
		const [paused] = (await overviewOf(api)).apps;
		expect(paused?.next_probe_at).toBeLessThanOrEqual(Date.now());
		expect(world.woken).toEqual([one.id]);
	});
});

test("alerts only go to Slack or Discord", async () => {
	const { api } = await new World().demo();
	for (const url of [
		"http://localhost:3999/hook",
		"http://169.254.169.254/",
		"https://hooks.slack.com.evil.test/services/x",
		"https://discord.com/other",
	]) {
		expect(await status(api.setAlertChannel({ url }))).toBe(400);
	}
	const url = "https://discord.com/api/webhooks/1/made-up";
	expect(await api.setAlertChannel({ url })).toEqual({ on: true });
	const overview = await overviewOf(api);
	expect(overview.hasAlertChannel).toBe(true);
	expect(JSON.stringify(overview)).not.toContain("made-up");
});

describe("over HTTP", () => {
	const world = new World();
	const start = (origin: string, headers: Record<string, string> = {}) =>
		app.request(
			`${origin}/rpc/start`,
			{ method: "POST", headers, body: "{}" },
			{
				DB: world.db,
				INTAKE_URL: "https://i.test/",
				TEST_APP_URL: "https://t.test/",
			},
		);

	test("sets a cookie that scripts and other sites can't use", async () => {
		const cookie = (await start("https://mint.test")).headers.get("set-cookie");
		expect(cookie).toMatch(/^__Host-mint=[\w-]{43};/);
		for (const part of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"]) {
			expect(cookie).toContain(part);
		}
		// Browsers don't keep a Secure cookie from plain http.
		const local = (await start("http://localhost")).headers.get("set-cookie");
		expect(local).toMatch(/^mint=/);
		expect(local).not.toContain("Secure");
	});

	test("refuses another site", async () => {
		const before = world.everything();
		for (const origin of ["https://evil.test", "null", "http://mint.test"]) {
			expect((await start("https://mint.test", { origin })).status).toBe(403);
		}
		expect(world.everything()).toEqual(before);
	});

	test("changes nothing on a plain link", async () => {
		const reply = await app.request(
			"https://mint.test/rpc/start",
			{},
			{
				DB: world.db,
				INTAKE_URL: "",
				TEST_APP_URL: "",
			},
		);
		expect(reply.status).toBe(405);
	});
});

test("one IPv6 customer counts as one network", () => {
	expect(networkOf("1.2.3.4")).toBe("1.2.3.4");
	expect(networkOf("2001:db8:1:2:3:4:5:6")).toBe("2001:db8:1:2");
	expect(networkOf("2001:db8:1:2::9")).toBe("2001:db8:1:2");
	expect(networkOf("2001:db8::9")).toBe("2001:db8:0:0");
	expect(networkOf(undefined)).toBeNull();
});
