import { describe, expect, setDefaultTimeout, test } from "bun:test";
import Stripe from "stripe";

import { FULL_TEXT } from "../src/held";
import { HANG_LIMIT, MINUTE, ok, World } from "./world";

setDefaultTimeout(HANG_LIMIT);

const RIGHT = "whsec_right";

type Row = {
	id: string;
	verified_at: number | null;
	held_reason: string | null;
	duplicate_of: string | null;
	duplicates: number;
	checked_version: number | null;
};

class HeldWorld extends World {
	constructor() {
		super();
		this.addApp("orders", ok);
	}

	/** As intake saves it. Without a version it was saved but never checked. */
	async hold(
		id: string,
		{
			eventId = `evt_${id}`,
			secret = RIGHT,
			version = 0 as number | null,
			body = JSON.stringify({ id: eventId }) as string | Uint8Array,
			signedAt = this.now,
		} = {},
	) {
		const signature = await Stripe.webhooks.generateTestHeaderStringAsync({
			payload: body as string,
			secret,
			timestamp: Math.floor(signedAt / 1000),
		});
		this.sqlite.run(
			`INSERT INTO events (id, source, event_id, received_at, held_reason,
				checked_version, held_size, headers, body)
			VALUES (?, 'stripe', ?, ?, ?, ?, ?, ?, ?)`,
			[
				id,
				version === null ? null : eventId,
				this.now,
				version === null ? null : "signature_wrong",
				version,
				version === null ? null : 500,
				JSON.stringify({ "stripe-signature": signature }),
				body,
			],
		);
		this.sqlite.run(
			"UPDATE senders SET held_count = held_count + 1, held_bytes = held_bytes + 500",
		);
	}

	async change(secret = RIGHT) {
		await this.held().setSecret(secret, this.now);
		await this.checkHeld();
	}

	event(id: string) {
		return this.sqlite
			.query("SELECT * FROM events WHERE id = ?")
			.get(id) as Row;
	}

	senderRow() {
		return this.sqlite.query("SELECT * FROM senders").get() as {
			held_count: number;
			held_bytes: number;
			refused_at: number | null;
		};
	}

	texts() {
		return this.posts.map((post) => post.text);
	}
}

describe("after the secret is fixed", () => {
	test("good events are delivered once, and fakes stay held", async () => {
		const world = new HeldWorld();
		for (let i = 0; i < 120; i++) await world.hold(`good${i}`);
		await world.hold("fake", { secret: "whsec_fake" });
		await world.live(2);
		expect(world.requests).toHaveLength(0);

		world.now += 60 * MINUTE;
		await world.change();
		expect(world.count("orders", "delivered")).toBe(120);
		expect(world.requests).toHaveLength(120);
		expect(world.event("fake")).toMatchObject({
			verified_at: null,
			held_reason: "signature_wrong",
			checked_version: 1,
		});
		expect(world.senderRow()).toMatchObject({ held_count: 1 });

		await world.live(5);
		expect(world.requests).toHaveLength(120);
	});

	test("the body is delivered exactly as it arrived", async () => {
		const world = new HeldWorld();
		const body = '{"id":"evt_a","name":"Zoë 테스트 🧾"}\r\n';
		await world.hold("text", { body });
		await world.change();
		expect(Buffer.from(world.requests[0]?.body ?? []).toString()).toBe(body);
	});

	test("the signature's age is judged by when the event arrived", async () => {
		const world = new HeldWorld();
		await world.hold("fresh");
		await world.hold("stale", { signedAt: world.now - 6 * MINUTE });
		world.now += 3 * 24 * 60 * MINUTE;
		await world.change();
		expect([...world.received("orders")]).toEqual(["fresh"]);
		expect(world.event("stale").held_reason).toBe("signature_too_old");
	});

	test("an app that chose the sender later gets nothing from before", async () => {
		const world = new HeldWorld();
		world.addApp("late", ok, []);
		world.choose("late", "stripe", world.now + MINUTE);
		await world.hold("a");
		world.now += 5 * MINUTE;
		await world.change();
		expect(world.received("late").size).toBe(0);
		expect(world.received("orders").size).toBe(1);
	});

	test("a second wrong secret changes nothing, and the right one still works", async () => {
		const world = new HeldWorld();
		for (let i = 0; i < 3; i++) await world.hold(`e${i}`);
		await world.change("whsec_also_wrong");
		expect(world.requests).toHaveLength(0);
		await world.change();
		expect(world.requests).toHaveLength(3);
	});

	test("an event held with the old secret after the recheck is found within a minute", async () => {
		const world = new HeldWorld();
		await world.change();
		await world.hold("late", { version: 0 });
		await world.live(2);
		expect(world.received("orders")).toEqual(new Set(["late"]));
	});
});

describe("only once", () => {
	test("two held copies of one event: one is delivered, one is a duplicate", async () => {
		const world = new HeldWorld();
		await world.hold("first", { eventId: "evt_same" });
		await world.hold("second", { eventId: "evt_same" });
		await world.change();
		expect(world.requests).toHaveLength(1);
		expect(world.event("first").duplicates).toBe(1);
		expect(world.event("second").duplicate_of).toBe("first");
		expect(world.senderRow().held_count).toBe(0);
	});

	test("a copy that was accepted before is not delivered again", async () => {
		const world = new HeldWorld();
		world.addEvent("accepted");
		await world.live(1);
		await world.hold("copy", { eventId: "evt_accepted" });
		await world.change();
		await world.live(3);
		expect(world.requests).toHaveLength(1);
		expect(world.event("copy").duplicate_of).toBe("accepted");
	});
});

describe("events that were saved but never checked", () => {
	test("are checked within a minute, without a new secret", async () => {
		const world = new HeldWorld();
		world.deployedSecret = RIGHT;
		await world.hold("good", { version: null });
		await world.hold("fake", { version: null, secret: "whsec_fake" });
		await world.live(1);
		expect(world.received("orders")).toEqual(new Set(["good"]));
		expect(world.event("fake")).toMatchObject({
			held_reason: "signature_wrong",
			checked_version: 0,
		});
		// The sizes were unknown, so they are filled in and counted.
		expect(world.senderRow().held_count).toBe(1);
		expect(world.senderRow().held_bytes).toBeGreaterThan(50);
	});
});

describe("alerts", () => {
	test("one per sender, however many are held", async () => {
		const world = new HeldWorld();
		for (let i = 0; i < 3; i++) {
			await world.hold(`e${i}`, { secret: "whsec_fake" });
		}
		await world.live(1);
		for (let i = 3; i < 30; i++) {
			await world.hold(`e${i}`, { secret: "whsec_fake" });
			await world.live(1);
		}
		expect(world.texts()).toEqual([
			"3 Stripe events are held because we couldn't confirm they came from Stripe. They are saved but not delivered. If you changed the signing secret in Stripe, update it in Mint and we'll check them again.",
		]);
	});

	test("again only for events held after the secret changed", async () => {
		const world = new HeldWorld();
		await world.hold("old", { secret: "whsec_fake" });
		await world.live(1);
		await world.change("whsec_also_wrong");
		await world.live(5);
		expect(world.posts).toHaveLength(1);
		await world.hold("new", { version: 1 });
		await world.live(2);
		expect(world.posts).toHaveLength(2);
		expect(world.texts()[1]).toStartWith("1 Stripe event is held");
	});

	test("one more when we start refusing events", async () => {
		const world = new HeldWorld();
		await world.hold("fake", { secret: "whsec_fake" });
		await world.live(1);
		world.sqlite.run("UPDATE senders SET refused_at = ?", [world.now]);
		await world.live(5);
		expect(world.texts().slice(1)).toEqual([FULL_TEXT]);
	});

	test("not sent late if the secret was fixed while the channel was down", async () => {
		const world = new HeldWorld();
		world.channelAnswer = () => new Response("", { status: 500 });
		await world.hold("good");
		await world.live(1);
		await world.change();
		world.channelAnswer = () => new Response(null, { status: 204 });
		await world.live(30);
		expect(world.posts).toEqual([]);
	});

	test("a problem with alerts never stops the recheck", async () => {
		const world = new HeldWorld();
		world.sqlite.run(
			"CREATE TRIGGER fail BEFORE INSERT ON sender_alerts BEGIN SELECT RAISE(ABORT, 'broken'); END",
		);
		await world.hold("good");
		await world.live(2);
		await world.change();
		expect(world.requests).toHaveLength(1);
	});
});

describe("clearing held events", () => {
	test("deletes exactly the ones listed, and nothing accepted or unchecked", async () => {
		const world = new HeldWorld();
		world.addEvent("accepted");
		await world.hold("seen", { secret: "whsec_fake" });
		await world.hold("arrived-later", { secret: "whsec_fake" });
		await world.hold("unchecked", { version: null });
		const deleted = await world
			.held()
			.clear(["seen", "accepted", "unchecked"], world.now);
		expect(deleted).toBe(1);
		const left = world.sqlite.query("SELECT id FROM events ORDER BY id").all();
		expect(left).toEqual([
			{ id: "accepted" },
			{ id: "arrived-later" },
			{ id: "unchecked" },
		]);
		expect(world.senderRow().held_count).toBe(2);
	});

	test("makes room again and allows a new alert", async () => {
		const world = new HeldWorld();
		await world.hold("fake", { secret: "whsec_fake" });
		await world.live(1);
		world.sqlite.run("UPDATE senders SET refused_at = 1");
		await world.held().clear(["fake"], world.now);
		expect(world.senderRow()).toMatchObject({
			held_count: 0,
			refused_at: null,
		});
		await world.hold("next", { secret: "whsec_fake" });
		await world.live(1);
		expect(world.posts).toHaveLength(2);
	});
});

test("a crash at any step loses nothing and delivers each event once", async () => {
	let crashes = 0;
	for (let crashAt = 1; ; crashAt++) {
		const world = new HeldWorld();
		// Two batches, so a crash can fall between them.
		for (let i = 0; i < 51; i++) await world.hold(`e${i}`);
		await world.hold("copy", { eventId: "evt_e0" });
		await world.hold("fake", { secret: "whsec_fake" });
		await world.held().setSecret(RIGHT, world.now);
		world.steps = 0;
		world.crashAt = crashAt;
		await world.checkHeld().catch(() => {});
		if (!world.crashed) break;

		crashes++;
		world.crashAt = Number.POSITIVE_INFINITY;
		world.crashed = false;
		// Only the one-minute check is left to notice.
		world.alarms.clear();
		await world.live(4);
		expect({
			crashAt,
			delivered: world.count("orders", "delivered"),
			// Only an event being sent as it crashed can arrive twice.
			sentTwice: world.requests.length - 51 <= 6,
			copy: world.event("copy").duplicate_of,
			duplicates: world.event("e0").duplicates,
			held: world.senderRow().held_count,
		}).toEqual({
			crashAt,
			delivered: 51,
			sentTwice: true,
			copy: "e0",
			duplicates: 1,
			held: 1,
		});
	}
	expect(crashes).toBeGreaterThan(20);
});
