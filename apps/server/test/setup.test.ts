import { beforeEach, describe, expect, test } from "bun:test";

import { overviewOf, World } from "./world";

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
		(error) => ({ status: error.status, message: error.message }),
	);
const deliveriesTo = (app: string) =>
	world.rows("SELECT * FROM deliveries WHERE app_id = ?", app).length;

describe("the setup page", () => {
	test("says whether events are arriving, and whether we could confirm them", async () => {
		expect((await demo.api.setup({})).last).toBeNull();
		await demo.api.sendSamples({ count: 1 });
		expect((await demo.api.setup({})).last?.held).toBe(0);
		await Bun.sleep(2);
		await demo.api.sendWrong({});
		expect((await demo.api.setup({})).last?.held).toBe(1);
	});

	test("an event with another secret is held, and that secret is the way out", async () => {
		const { secret, error } = await demo.api.sendWrong({});
		expect(error).toBeNull();
		expect(await demo.api.held({})).toHaveLength(1);
		expect(deliveriesTo(demo.app.id)).toBe(0);
		await demo.api.setSecret({ secret });
		expect((await demo.api.held({}))[0]?.checking).toBe(1);
		// A secret someone entered is never shown again.
		expect((await overviewOf(demo.api)).stripe.secret).toBeNull();
	});

	test("saves an alert channel only if a message gets through, and never shows it", async () => {
		const url = "https://discord.com/api/webhooks/1/secret-part";
		world.channelError = "discord replied 404";
		expect(await problem(demo.api.setAlertChannel({ url }))).toEqual({
			status: 400,
			message:
				"The test message didn't arrive: discord replied 404. Not saved.",
		});
		expect((await demo.api.setup({})).channel).toBeNull();

		world.channelError = null;
		await demo.api.setAlertChannel({ url });
		const setup = await demo.api.setup({});
		expect(setup.channel).toBe("Discord");
		const seen = JSON.stringify([setup, await overviewOf(demo.api)]);
		expect(seen).not.toContain("secret-part");

		await demo.api.setAlertChannel({ url: null });
		expect((await demo.api.setup({})).channel).toBeNull();
		expect(world.greeted).toEqual([url, url]);
	});

	test("an app gets a sender's events only while it chose that sender", async () => {
		const [app, other] = [demo.app.id, demo.overview.apps[1]?.id ?? ""];
		await demo.api.chooseSender({ app, sender: "stripe", on: false });
		// Twice does no harm.
		await demo.api.chooseSender({ app, sender: "stripe", on: false });
		await demo.api.sendSamples({ count: 2 });
		expect([deliveriesTo(app), deliveriesTo(other)]).toEqual([0, 2]);

		await Bun.sleep(5);
		await demo.api.chooseSender({ app, sender: "stripe", on: true });
		await demo.api.chooseSender({ app, sender: "stripe", on: true });
		await Bun.sleep(5);
		await demo.api.sendSamples({ count: 1 });
		// Only the new one: what arrived before stays away.
		expect([deliveriesTo(app), deliveriesTo(other)]).toEqual([1, 3]);
	});

	test("an app that isn't a test app can't choose unsigned test events", async () => {
		const app = demo.app.id;
		world.sqlite.run("UPDATE apps SET test_mode = NULL WHERE id = ?", [app]);
		const choose = demo.api.chooseSender({ app, sender: "test", on: true });
		expect((await problem(choose))?.status).toBe(404);
	});
});

describe("speeding up time", () => {
	const spedUp = async () => (await overviewOf(demo.api)).spedUp;
	const run = (sql: string) => world.sqlite.run(sql);

	test("changes the waits of this sandbox and no other", async () => {
		const other = await world.demo();
		await demo.api.setSpeed({ spedUp: true });
		const { waits } = await overviewOf(demo.api);
		expect(waits).toMatchObject({
			alertAfter: 10_000,
			remindAfter: 30_000,
			giveUpAfter: 60_000,
			replyWithin: 3_000,
		});
		expect((await overviewOf(other.api)).waits.alertAfter).toBe(600_000);
		await demo.api.setSpeed({ spedUp: false });
		expect(await spedUp()).toBe(false);
	});

	test("is locked while something waits, fails, is queued or isn't settled", async () => {
		const refused = async (on: boolean) => {
			const call = demo.api.setSpeed({ spedUp: on });
			expect((await problem(call))?.status).toBe(409);
			expect(await spedUp()).toBe(!on);
		};
		const allowed = async (on: boolean) => {
			await demo.api.setSpeed({ spedUp: on });
			expect(await spedUp()).toBe(on);
		};
		const app = demo.app.id;

		await demo.api.sendSamples({ count: 1 });
		await refused(true);
		run("UPDATE deliveries SET status = 'delivered'");
		await allowed(true);

		run("UPDATE apps SET failing_since = 1");
		await refused(false);
		run("UPDATE apps SET failing_since = NULL");

		run(`INSERT INTO outages (id, app_id, kind, started_at, recovered_at)
			VALUES ('o', '${app}', 'app_down', 1, 2)`);
		await refused(false);
		run("UPDATE outages SET settled_at = 3");

		run(`INSERT INTO replays (id, choice, created_at) VALUES ('r', '{}', 1)`);
		run(`INSERT INTO replay_events (replay_id, app_id, event_id)
			SELECT 'r', '${app}', id FROM events`);
		await refused(false);
		run("UPDATE replay_events SET status = 'started'");

		// An event that needs a person waits for nothing.
		run("UPDATE deliveries SET status = 'needs_you'");
		await allowed(false);
	});

	test("is only for demos", async () => {
		run("UPDATE sandboxes SET kind = 'owner' WHERE kind = 'demo'");
		const call = demo.api.setSpeed({ spedUp: true });
		expect((await problem(call))?.status).toBe(409);
	});
});
