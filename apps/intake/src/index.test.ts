import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { asD1, migratedDatabase, migrations } from "@mint/db/test/fake-d1";
import { MAX_HELD_BYTES, MAX_HELD_EVENTS } from "@mint/senders/held";
import Stripe from "stripe";

import type { IntakeEnv } from "./env";
import worker from "./index";
import { MAX_BODY_BYTES } from "./limits";
import { forgetSenders } from "./senders";

const SECRET = "whsec_made_up_for_tests";
const EVENT = '{"id":"evt_1","amount": 4200,"customer":"Zoë 테스트"}';

describe("saving", () => {
	test("returns an error, never 200, when the event can't be saved", async () => {
		const brokenDb = {
			prepare: () => ({
				bind: () => ({
					first: async () => ({
						source: "stripe",
						sandbox_id: "owner",
						kind: "stripe",
					}),
				}),
			}),
			batch() {
				throw new Error("D1 is down");
			},
		} as unknown as D1Database;
		expect((await send({ DB: brokenDb })).status).toBe(503);
	});

	test("saves the exact bytes and headers", async () => {
		const sqlite = migratedDatabase();
		const signature = await sign(EVENT);
		const reply = await send({ DB: asD1(sqlite), signature });

		expect(reply.status).toBe(200);
		const [row] = rows(sqlite);
		expect(await reply.json()).toEqual({ id: row?.id, status: "accepted" });
		expect(row?.body).toBe(EVENT);
		expect(JSON.parse(row?.headers ?? "")["stripe-signature"]).toBe(signature);
	});

	test("rejects a wrong key, an unknown sender and an event over 1 MB", async () => {
		const DB = asD1(migratedDatabase());
		expect((await send({ DB, path: "/in/wrong-key/stripe" })).status).toBe(404);
		expect((await send({ DB, path: "/in/right-key/other" })).status).toBe(404);
		const body = "x".repeat(MAX_BODY_BYTES + 1);
		expect((await send({ DB, body })).status).toBe(413);
	});
});

describe("the stored body has exactly the bytes received", () => {
	const bytes = (...parts: (string | number[])[]) =>
		Buffer.concat(parts.map((part) => Buffer.from(part as string)));
	const bodies: [string, string, Buffer][] = [
		["plain JSON", "text", bytes('{"id":"evt_1"}')],
		["accents, Korean and emoji", "text", bytes('{"a":"Zoë 테스트 🧾"}')],
		["Windows line endings", "text", bytes("{\r\n}\r\n")],
		["a leading byte-order mark", "text", bytes([0xef, 0xbb, 0xbf], "{}")],
		["empty", "text", bytes("")],
		["one invalid byte", "blob", bytes('{"a":"', [0xff], '"}')],
		["half a character at the end", "blob", bytes("{}", [0xe2, 0x82])],
		["a zero byte", "blob", bytes("a", [0], "b")],
	];
	test.each(bodies)("%s", async (_, storedAs, body) => {
		const sqlite = migratedDatabase();
		await send({ DB: asD1(sqlite), body, signature: "" });
		const row = sqlite
			.query(
				"SELECT typeof(body) AS type, hex(CAST(body AS BLOB)) AS hex FROM events",
			)
			.get() as { type: string; hex: string };
		expect(row).toEqual({
			type: storedAs,
			hex: body.toString("hex").toUpperCase(),
		});
	});

	test("an event that is not valid text still passes its signature check", async () => {
		const sqlite = migratedDatabase();
		const body = bytes('{"id":"evt_1","a":"', [0xff], '"}');
		const timestamp = Math.floor(Date.now() / 1000);
		const v1 = createHmac("sha256", SECRET)
			.update(`${timestamp}.`)
			.update(body)
			.digest("hex");
		const signature = `t=${timestamp},v1=${v1}`;
		const reply = await send({ DB: asD1(sqlite), body, signature });
		expect(await reply.json()).toMatchObject({ status: "accepted" });
	});
});

describe("signatures", async () => {
	const minutesAgo = (n: number) => Math.floor(Date.now() / 1000) - n * 60;
	const right = await sign(EVENT);
	const wrong = await sign(EVENT, { secret: "whsec_other" });
	const wrongV1 = wrong.split(",")[1];

	const accepted: [string, string][] = [
		["signed with our secret", right],
		["signed 4 minutes ago", await sign(EVENT, { timestamp: minutesAgo(4) })],
		[
			"two signatures while a secret is replaced",
			right.replace(",", `,${wrongV1},`),
		],
		["extra parts we don't know", `payload=ab,${right},secret=x`],
	];
	test.each(accepted)("accepts: %s", async (_, signature) => {
		const sqlite = migratedDatabase();
		const reply = await send({ DB: asD1(sqlite), signature });
		expect(await reply.json()).toMatchObject({ status: "accepted" });
		expect(rows(sqlite)[0]).toMatchObject({ event_id: "evt_1" });
	});

	const held: [string, string, Partial<Sent>][] = [
		["no signature", "signature_missing", { signature: "" }],
		[
			"only a v0 signature",
			"signature_missing",
			{ signature: right.replace("v1=", "v0=") },
		],
		["another secret", "signature_wrong", { signature: wrong }],
		[
			"a changed body",
			"signature_wrong",
			{ signature: right, body: `${EVENT} ` },
		],
		[
			"our secret is not set",
			"signature_wrong",
			{ signature: right, secret: "" },
		],
		[
			"signed 6 minutes ago",
			"signature_too_old",
			{ signature: await sign(EVENT, { timestamp: minutesAgo(6) }) },
		],
		[
			"no event ID",
			"event_id_missing",
			{ body: "{}", signature: await sign("{}") },
		],
		[
			"not JSON",
			"event_id_missing",
			{ body: "hello", signature: await sign("hello") },
		],
	];
	test.each(held)("holds, with a 200: %s", async (_, reason, sent) => {
		const sqlite = migratedDatabase();
		const reply = await send({ DB: asD1(sqlite), ...sent });
		expect(reply.status).toBe(200);
		expect(await reply.json()).toMatchObject({ status: "held" });
		const [row] = rows(sqlite);
		expect(row).toMatchObject({ held_reason: reason, verified_at: null });
		expect(row?.body).toBe(sent.body ?? EVENT);
	});
});

describe("duplicates", () => {
	test("counts the same event once and notes the extra copies", async () => {
		const sqlite = migratedDatabase();
		const DB = asD1(sqlite);
		const first = (await (await send({ DB })).json()) as { id: string };
		for (let i = 0; i < 2; i++) {
			const reply = await send({ DB });
			expect(reply.status).toBe(200);
			expect(await reply.json()).toEqual({ id: first.id, status: "duplicate" });
		}
		expect(rows(sqlite)).toHaveLength(1);
		expect(rows(sqlite)[0]?.duplicates).toBe(2);
	});

	test("a forged copy can't block or replace the genuine event", async () => {
		const sqlite = migratedDatabase();
		const DB = asD1(sqlite);
		const statuses = [];
		for (const signature of ["", await sign(EVENT), ""]) {
			const reply = await send({ DB, signature });
			statuses.push(((await reply.json()) as { status: string }).status);
		}
		expect(statuses).toEqual(["held", "accepted", "held"]);
		expect(rows(sqlite)).toHaveLength(3);
	});

	test("the database itself refuses a second verified copy", async () => {
		const sqlite = migratedDatabase();
		await send({ DB: asD1(sqlite) });
		expect(() =>
			sqlite.run(
				`INSERT INTO events (id, source, event_id, received_at, verified_at, headers, body)
				VALUES ('second', 'stripe', 'evt_1', 1, 1, '{}', x'00')`,
			),
		).toThrow("UNIQUE");
	});
});

test("the migration keeps events saved before it, as not verified", () => {
	const [first, ...rest] = migrations();
	const sqlite = new Database(":memory:");
	sqlite.run(first ?? "");
	sqlite.run("INSERT INTO events VALUES ('old', 'load-1', 1, '{}', x'00ff')");
	for (const migration of rest) sqlite.run(migration);
	expect(rows(sqlite)).toMatchObject([{ id: "old", verified_at: null }]);
	expect(rows(sqlite)[0]?.body).toEqual(new Uint8Array([0, 255]));
});

describe("creating deliveries", () => {
	const addApp = (
		sqlite: Database,
		id: string,
		chosenAt: number,
		source = "stripe",
	) => {
		sqlite.run(
			"INSERT INTO apps (id, name, url, secret, added_at) VALUES (?, ?, 'x', 'x', 0)",
			[id, id],
		);
		sqlite.run(
			"INSERT INTO app_sources (source, app_id, chosen_at) VALUES (?, ?, ?)",
			[source, id, chosenAt],
		);
	};
	const deliveries = (sqlite: Database) =>
		sqlite.query("SELECT app_id, status FROM deliveries ORDER BY 1").all();

	test("one per app that had already chosen this sender, and wakes each", async () => {
		const sqlite = migratedDatabase();
		addApp(sqlite, "orders", 1);
		addApp(sqlite, "stock", 2);
		addApp(sqlite, "chose-later", Date.now() + 60_000);
		addApp(sqlite, "shopify-only", 1, "shopify");
		const reply = await send({ DB: asD1(sqlite) });
		expect(deliveries(sqlite)).toEqual([
			{ app_id: "orders", status: "waiting" },
			{ app_id: "stock", status: "waiting" },
		]);
		expect(reply.woken).toEqual([["orders", "stock"]]);
	});

	test("none for a held event, and none again for a duplicate", async () => {
		const sqlite = migratedDatabase();
		addApp(sqlite, "orders", 1);
		const DB = asD1(sqlite);
		expect((await send({ DB, signature: "" })).woken).toEqual([]);
		expect(deliveries(sqlite)).toHaveLength(0);
		await send({ DB });
		expect((await send({ DB })).woken).toEqual([]);
		expect(deliveries(sqlite)).toHaveLength(1);
	});

	test("if deliveries can't be created, the event isn't accepted either", async () => {
		const sqlite = migratedDatabase();
		sqlite.run("DROP TABLE deliveries");
		expect((await send({ DB: asD1(sqlite) })).status).toBe(503);
		expect(rows(sqlite)).toHaveLength(0);
	});
});

describe("changing the secret", () => {
	const NEW = "whsec_new";
	const change = (sqlite: Database) =>
		sqlite.run("UPDATE senders SET secret = ?, secret_version = 1", [NEW]);

	test("the new one works at once, even if a Worker remembers the old one", async () => {
		const sqlite = migratedDatabase();
		const DB = asD1(sqlite);
		await send({ DB });
		change(sqlite);
		const body = '{"id":"evt_2"}';
		const signature = await sign(body, { secret: NEW });
		const reply = await send({ DB, body, signature, remember: true });
		expect(await reply.json()).toMatchObject({ status: "accepted" });
	});

	test("the old one no longer works, and we note what it was checked with", async () => {
		const sqlite = migratedDatabase();
		change(sqlite);
		const reply = await send({ DB: asD1(sqlite) });
		expect(await reply.json()).toMatchObject({ status: "held" });
		expect(rows(sqlite)[0]).toMatchObject({ checked_version: 1 });
	});
});

describe("the limit on held events", () => {
	const sender = (sqlite: Database) =>
		sqlite.query("SELECT * FROM senders").get() as {
			held_count: number;
			held_bytes: number;
			refused_at: number | null;
		};

	test("counts held events and their size, not accepted ones", async () => {
		const sqlite = migratedDatabase();
		const DB = asD1(sqlite);
		await send({ DB });
		await send({ DB, signature: "" });
		const row = sqlite
			.query(
				"SELECT length(CAST(body AS BLOB)) + length(headers) AS size FROM events WHERE verified_at IS NULL",
			)
			.get() as { size: number };
		expect(sender(sqlite)).toMatchObject({
			held_count: 1,
			held_bytes: row.size,
			refused_at: null,
		});
	});

	test.each([
		["events", "held_count", MAX_HELD_EVENTS - 1],
		["bytes", "held_bytes", MAX_HELD_BYTES - 100],
	])(
		"too many %s: refuses fakes, still accepts good ones",
		async (_, column, almost) => {
			const sqlite = migratedDatabase();
			const DB = asD1(sqlite);
			sqlite.run(`UPDATE senders SET ${column} = ?`, [almost]);
			const first = await send({ DB, signature: "" });
			expect(first.status).toBe(200);
			const second = await send({ DB, signature: "" });
			expect(second.status).toBe(503);
			const { refused_at } = sender(sqlite);
			expect(refused_at).not.toBeNull();
			await send({ DB, signature: "" });
			expect(sender(sqlite).refused_at).toBe(refused_at);
			expect(await (await send({ DB })).json()).toMatchObject({
				status: "accepted",
			});
			expect(rows(sqlite)).toHaveLength(2);
		},
	);
});

describe("setup", () => {
	const calls: unknown[][] = [];
	const setup = (
		what: string,
		method: string,
		body?: unknown,
		key = "setup-key",
	) =>
		worker.fetch(
			new Request(`https://intake.test/setup/stripe/${what}`, {
				method,
				headers: { authorization: `Bearer ${key}` },
				body: body === undefined ? undefined : JSON.stringify(body),
			}) as Parameters<typeof worker.fetch>[0],
			{
				INTAKE_KEY: "right-key",
				SETUP_KEY: "setup-key",
				DELIVERY: {
					setSecret: async (...args: unknown[]) => void calls.push(args),
					listHeld: async () => [],
					clearHeld: async (...args: unknown[]) => calls.push(args),
				},
			} as unknown as IntakeEnv,
			{} as ExecutionContext,
		);

	test("needs its own key: the intake key is not enough", async () => {
		for (const key of ["right-key", "", "wrong"]) {
			for (const [what, method] of [
				["secret", "PUT"],
				["held", "GET"],
				["held", "DELETE"],
			] as const) {
				const body = method === "GET" ? undefined : {};
				expect((await setup(what, method, body, key)).status).toBe(401);
			}
		}
		expect(calls).toEqual([]);
	});

	test("refuses what can't be a signing secret, and never repeats it", async () => {
		for (const secret of ["", "sk_live_made_up", 5, undefined]) {
			const reply = await setup("secret", "PUT", { secret });
			expect(reply.status).toBe(400);
			expect(await reply.text()).not.toContain("made_up");
		}
		const reply = await setup("secret", "PUT", { secret: " whsec_abc\n" });
		expect(await reply.text()).not.toContain("abc");
		expect(calls).toEqual([["owner", "whsec_abc"]]);
	});

	test("deleting needs a list of events", async () => {
		expect((await setup("held", "DELETE", {})).status).toBe(400);
		expect((await setup("held", "DELETE", { ids: "all" })).status).toBe(400);
	});
});

type Sent = {
	DB: D1Database;
	path: string;
	body: string | Buffer;
	signature: string;
	secret: string;
	/** Keep what the Worker remembers from the previous request. */
	remember: boolean;
};

async function send({
	DB,
	path = "/in/right-key/stripe",
	body = EVENT,
	signature,
	secret = SECRET,
	remember = false,
}: Partial<Sent>) {
	if (!remember) forgetSenders();
	const signed = signature ?? (await sign(String(body)));
	const env = {
		DB,
		INTAKE_KEY: "right-key",
		STRIPE_WEBHOOK_SECRET: secret,
	} as IntakeEnv;
	const request = new Request(`https://intake.test${path}`, {
		method: "POST",
		headers: signed ? { "stripe-signature": signed } : {},
		body,
	});
	const woken: string[][] = [];
	env.DELIVERY = {
		wake: async (appIds) => void woken.push(appIds),
	} as typeof env.DELIVERY;
	const reply = await worker.fetch(
		request as Parameters<typeof worker.fetch>[0],
		env,
		{ waitUntil() {} } as unknown as ExecutionContext,
	);
	return Object.assign(reply, { woken });
}

/** Signed by Stripe's own library, so our check is tested against theirs. */
function sign(
	payload: string,
	options: { secret?: string; timestamp?: number } = {},
) {
	return Stripe.webhooks.generateTestHeaderStringAsync({
		payload,
		secret: SECRET,
		...options,
	});
}

type Row = {
	id: string;
	event_id: string | null;
	verified_at: number | null;
	held_reason: string | null;
	duplicates: number;
	headers: string;
	body: string | Uint8Array;
};

function rows(sqlite: Database) {
	return sqlite.query("SELECT * FROM events").all() as Row[];
}
