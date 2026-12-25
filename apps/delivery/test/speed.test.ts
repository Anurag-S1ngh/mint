import { expect, setDefaultTimeout, test } from "bun:test";

import { broken, HANG_LIMIT, ok, START, World } from "./world";

setDefaultTimeout(HANG_LIMIT);

function spedUp(events: number) {
	const world = new World();
	world.sqlite.run("UPDATE sandboxes SET sped_up = 1");
	world.addApp("orders", broken);
	world.addEvents(events);
	return world;
}

const posts = (world: World) =>
	world.posts.map(({ at, text }) => ({ second: Math.round(at * 60), text }));

test("a day of retries and alerts takes a minute, and says so", async () => {
	const world = spedUp(20);
	for (const app of await world.sweep()) await world.start(app);
	await world.live(3);

	expect(world.count("orders", "needs_you")).toBe(20);
	expect(posts(world)).toEqual([
		{
			second: 10,
			text: "[Sped-up test] orders has been failing for 10 seconds. 20 events are saved and waiting. Its last answer was error 500. We keep trying, so you don't need to resend anything.",
		},
		{
			second: 30,
			text: "[Sped-up test] orders is still down after 30 seconds. 20 events are saved and waiting. Its last answer was error 500. We keep trying, but retries start to stop in 30 seconds.",
		},
		{
			second: expect.any(Number),
			text: "[Sped-up test] orders has been down for 1 minute. We have stopped retrying 20 events for orders after 1 minute. More will follow while it stays down. They are saved and need you.",
		},
	]);
	const stopped = posts(world)[2]?.second ?? 0;
	expect(stopped).toBeGreaterThanOrEqual(60);
	expect(stopped).toBeLessThanOrEqual(66);
	const outage = world.sqlite.query("SELECT sped_up FROM outages").all();
	expect(outage).toEqual([{ sped_up: 1 }]);
});

test("nothing is lost or sent twice when the app comes back", async () => {
	const world = spedUp(20);
	for (const app of await world.sweep()) await world.start(app);
	await world.live(0.5);
	world.setAnswer("orders", ok);
	const from = world.requests.length;
	await world.live(2);
	expect(world.count("orders", "delivered")).toBe(20);
	const after = world.requests.slice(from).map((request) => request.event);
	expect(after).toHaveLength(20);
	expect(new Set(after).size).toBe(20);
	expect(world.posts.at(-1)?.text).toStartWith("[Sped-up test] orders is back");
});

test("other sandboxes keep their normal waits", async () => {
	const world = spedUp(0);
	world.sqlite.run(
		"INSERT INTO sandboxes (id, kind, created_at, last_used_at) VALUES ('b', 'demo', 1, 1)",
	);
	world.addApp("slowly", broken);
	world.sqlite.run("UPDATE apps SET sandbox_id = 'b' WHERE id = 'slowly'");
	world.addEvents(6);
	for (const app of await world.sweep()) await world.start(app);
	await world.live(3, ["orders", "slowly"]);
	expect(world.count("orders", "needs_you")).toBe(6);
	expect(world.count("slowly", "waiting")).toBe(6);
	expect(world.now).toBe(START + 3 * 60_000);
});
