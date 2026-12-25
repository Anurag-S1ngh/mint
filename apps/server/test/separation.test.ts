import { expect, test } from "bun:test";
import { appRouter } from "@mint/api/routers/index";

import { overviewOf, World } from "./world";

/** A sandbox with something of everything in it. */
async function busySandbox(world: World) {
	const demo = await world.demo();
	const { api, app, overview } = demo;
	const sent = await api.sendSamples({ count: 3 });
	const event = sent.saved[0] ?? "";
	// Held: not signed.
	const held = (await (
		await world.post(demo.path, { method: "POST", body: '{"id":"evt_fake"}' })
	).json()) as { id: string };
	world.sqlite.run(
		`UPDATE deliveries SET status = 'delivered', delivered_at = 5
		WHERE event_id = ?`,
		[event],
	);
	world.sqlite.run(
		`INSERT INTO attempts (event_id, app_id, number, started_at, reply)
		VALUES (?, ?, 1, 1, 'private reply')`,
		[event, app.id],
	);
	const outage = crypto.randomUUID();
	world.sqlite.run(
		"INSERT INTO outages (id, app_id, kind, started_at) VALUES (?, ?, 'app_down', 1)",
		[outage, app.id],
	);
	world.sqlite.run("INSERT INTO outage_events VALUES (?, ?)", [outage, event]);
	world.sqlite.run(
		`INSERT INTO alerts (id, outage_id, app_id, kind, text, created_at, next_try_at)
		VALUES (?, ?, ?, 'failing', 'private alert', 1, 1)`,
		[crypto.randomUUID(), outage, app.id],
	);
	const replay = crypto.randomUUID();
	const choice = { events: [event], apps: [app.id] };
	await api.startReplay({ id: replay, choice, expected: 1 });
	const link = await api.makeLink({});
	// One of their own that is in use, and one that waits for its code.
	await api.addApp({ name: "In use", url: "https://used.example.com/" });
	await api.confirmApp({ code: world.codes.at(-1)?.code ?? "" });
	const own = (await api.setup({})).ownApps[0]?.id ?? "";
	await api.addApp({ name: "Theirs", url: "https://theirs.example.com/" });
	return { ...demo, event, held: held.id, outage, replay, link, own, overview };
}

test("nobody can see or change another sandbox, whatever they try", async () => {
	const world = new World();
	const theirs = await busySandbox(world);
	const mine = await world.demo();
	const { api, app } = mine;
	const [myEvent = ""] = (await api.sendSamples({ count: 1 })).saved;

	const newId = () => crypto.randomUUID();
	const refused = async (call: Promise<unknown>) => {
		expect(await call.catch((error) => error.status)).toBeOneOf([400, 404]);
	};
	const toMine = { apps: [app.id] };
	const toTheirs = { apps: [theirs.app.id] };
	const everyTime = { from: 0, to: Number.MAX_SAFE_INTEGER };
	const nothing = async (choice: Parameters<typeof api.previewReplay>[0]) =>
		expect((await api.previewReplay(choice)).total).toBe(0);

	// One entry per action, so a new action without an attempt fails here.
	const attempts: Record<keyof typeof appRouter, () => Promise<unknown>> = {
		start: async () => expect(await api.start({})).toEqual({ isNew: false }),
		open: () => refused(api.open({ key: "x".repeat(43), leaveCurrent: true })),
		makeLink: () => api.makeLink({}),
		overview: async () =>
			expect((await overviewOf(api)).apps.map((a) => a.id)).not.toContain(
				theirs.app.id,
			),
		setMode: () => refused(api.setMode({ app: theirs.app.id, mode: "fail" })),
		tryNow: async () =>
			expect(await api.tryNow({ app: theirs.app.id })).toEqual({
				tried: false,
			}),
		sendSamples: () => api.sendSamples({ count: 1 }),
		sendWrong: () => api.sendWrong({}),
		setSpeed: async () => {
			// Only my own sandbox. It is refused here because my events wait.
			const status = await api
				.setSpeed({ spedUp: true })
				.catch((error) => error.status);
			expect(status).toBe(409);
		},
		setup: async () => {
			const { last, chosen, ownApps, newApp } = await api.setup({});
			expect([ownApps, newApp]).toEqual([[], null]);
			expect(last).not.toBeNull();
			expect(chosen.map((one) => one.app)).not.toContain(theirs.app.id);
		},
		chooseSender: async () => {
			for (const on of [true, false]) {
				await refused(
					api.chooseSender({ app: theirs.app.id, sender: "stripe", on }),
				);
			}
		},
		// Before I add one myself, so that all I could use is their code.
		confirmApp: async () => {
			const code = world.codes.at(-1)?.code ?? "";
			await refused(api.confirmApp({ code }));
		},
		addApp: async () => {
			await api.addApp({ name: "Mine", url: "https://theirs.example.com/" });
			expect(world.codes).toHaveLength(3);
		},
		removeApp: async () => {
			await refused(api.removeApp({ app: theirs.own }));
			await refused(api.removeApp({ app: theirs.app.id }));
		},
		events: async () => {
			expect(await api.events({})).toHaveLength(3);
			// Not even by asking for what comes after one of theirs.
			const after = { received_at: Date.now() + 1000, id: theirs.event };
			expect(await api.events({ after })).toHaveLength(3);
			expect(await api.events({ app: theirs.app.id })).toEqual([]);
			expect(await api.events({ text: theirs.event })).toEqual([]);
			const mine = await api.events({ status: "held" });
			expect(mine.map((event) => event.id)).not.toContain(theirs.held);
		},
		eventIds: async () => {
			expect(await api.eventIds({})).toHaveLength(2);
			expect(await api.eventIds({ app: theirs.app.id })).toEqual([]);
			expect(await api.eventIds({ text: theirs.event })).toEqual([]);
		},
		event: async () => {
			await refused(api.event({ id: theirs.event }));
			await refused(api.event({ id: theirs.held }));
		},
		outages: async () => expect(await api.outages({})).toEqual([]),
		outage: () => refused(api.outage({ id: theirs.outage })),
		alerts: async () => expect(await api.alerts({})).toEqual([]),
		setAlertChannel: () =>
			api.setAlertChannel({ url: "https://hooks.slack.com/services/mine" }),
		held: async () => {
			const mine = (await api.held({})).map((event) => event.id);
			expect(mine).not.toContain(theirs.held);
		},
		clearHeld: async () =>
			expect(await api.clearHeld({ ids: [theirs.held] })).toEqual({
				deleted: 0,
			}),
		setSecret: () => api.setSecret({ secret: "whsec_mine" }),
		previewReplay: async () => {
			await nothing({ choice: { ...toMine, events: [theirs.event] } });
			await nothing({ choice: { ...toMine, outage: theirs.outage } });
			await nothing({ choice: { ...toTheirs, ...everyTime } });
			await nothing({ choice: { ...toTheirs, events: [theirs.event] } });
		},
		startReplay: async () => {
			const start = (id: string, choice: object) =>
				refused(api.startReplay({ id, choice: choice as never, expected: 1 }));
			await start(newId(), { ...toMine, events: [theirs.event] });
			await start(newId(), { ...toMine, outage: theirs.outage });
			await start(newId(), { ...toTheirs, events: [theirs.event] });
			// My own event, but to their app.
			await start(newId(), { ...toTheirs, events: [myEvent] });
			await start(newId(), { ...toTheirs, ...everyTime });
			// An ID that is already used must not return somebody else's replay.
			await start(theirs.replay, {
				...toMine,
				...everyTime,
				includeDelivered: true,
			});
		},
		replay: () => refused(api.replay({ id: theirs.replay })),
		stopReplay: () => refused(api.stopReplay({ id: theirs.replay })),
	};

	/** Everything of theirs, wherever it is stored. */
	const theirRows = () => {
		const theirIds = [
			theirs.app.id,
			theirs.event,
			theirs.held,
			theirs.outage,
			theirs.replay,
			...world
				.rows<{ id: string }>(
					"SELECT sandbox_id AS id FROM apps WHERE id = ?",
					theirs.app.id,
				)
				.map((row) => row.id),
		];
		return Object.entries(world.everything()).flatMap(([table, rows]) =>
			rows
				.map((row) => `${table} ${JSON.stringify(row)}`)
				.filter((row) => theirIds.some((id) => row.includes(id))),
		);
	};
	const before = theirRows();
	expect(before.length).toBeGreaterThan(12);
	expect(Object.keys(attempts).sort()).toEqual(Object.keys(appRouter).sort());
	for (const attempt of Object.values(attempts)) {
		await attempt();
		expect(theirRows()).toEqual(before);
	}

	// The same calls do work for whoever owns it, so they failed for the right reason.
	expect(
		(await theirs.api.event({ id: theirs.event })).attempts[0]?.reply,
	).toBe("private reply");
	expect(await theirs.api.outages({})).toHaveLength(1);
	// The one it held up, and two that still wait: it isn't over.
	expect((await theirs.api.outage({ id: theirs.outage })).rows).toHaveLength(3);
	expect(await theirs.api.eventIds({ text: theirs.event })).toHaveLength(1);
	expect((await theirs.api.alerts({}))[0]?.text).toBe("private alert");
	expect(await theirs.api.held({})).toHaveLength(1);
	expect((await theirs.api.replay({ id: theirs.replay })).id).toBe(
		theirs.replay,
	);
	expect(await theirs.api.clearHeld({ ids: [theirs.held] })).toEqual({
		deleted: 1,
	});
});

test("without a sandbox, every action but opening one is refused", async () => {
	const world = new World();
	const { api, context } = world.browser();
	for (const key of [null, "made-up"]) {
		context.key = key;
		for (const [name, call] of Object.entries(api)) {
			if (name === "start" || name === "open") continue;
			if (name === "overview") {
				// Every page asks this first, so "nothing yet" is an answer.
				expect(await api.overview({})).toBeNull();
				continue;
			}
			const status = await (call as (input: object) => Promise<unknown>)(
				{},
			).catch((error) => error.status);
			expect([name, status]).toEqual([name, 401]);
		}
	}
	expect(world.rows("SELECT * FROM sandboxes")).toHaveLength(1);
});

test("the same event sent to two sandboxes counts once in each", async () => {
	const world = new World();
	const [a, b] = [await world.demo(), await world.demo()];
	const { stripeSignature } = await import("@mint/senders/samples");
	const body = '{"id":"evt_same"}';
	const send = async ({ path, overview }: typeof a) => {
		const secret = overview.stripe.secret ?? "";
		const signature = await stripeSignature(body, secret, Date.now());
		const reply = await world.post(path, {
			method: "POST",
			headers: { "stripe-signature": signature },
			body,
		});
		return ((await reply.json()) as { status: string }).status;
	};
	expect(await send(a)).toBe("accepted");
	expect(await send(b)).toBe("accepted");
	expect(await send(a)).toBe("duplicate");
	// Signed with b's secret but sent to a: not proven, so held.
	expect(await send({ ...b, path: a.path })).toBe("held");
	expect(await b.api.events({})).toHaveLength(1);
});
