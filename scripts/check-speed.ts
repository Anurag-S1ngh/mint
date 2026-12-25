/**
 * Three visitors at once: an outage with time sped up until retries stop, one
 * that recovers, and an event held for a wrong secret. Takes about two minutes.
 *
 *   bun scripts/check-speed.ts http://localhost:3001
 */
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";

import type { AppRouterClient } from "../packages/api/src/routers/index";

const site = (process.argv[2] ?? "http://localhost:3001").replace(/\/$/, "");
let failed = false;

function check(what: string, ok: boolean, detail: unknown = "") {
	console.log(ok ? "  ok  " : " FAIL ", what, detail);
	failed ||= !ok;
}

/** One browser with its own sandbox: it keeps its cookie and never shows it. */
async function visitor() {
	let cookie = "";
	const api: AppRouterClient = createORPCClient(
		new RPCLink({
			url: `${site}/rpc`,
			fetch: async (request: Request, init: RequestInit) => {
				const headers = new Headers(request.headers);
				if (cookie) headers.set("cookie", cookie);
				const reply = await fetch(new Request(request, { headers }), init);
				const [set] = reply.headers.getSetCookie();
				if (set) cookie = set.split(";")[0] ?? "";
				return reply;
			},
		}),
	);
	await api.start({});
	const [orders, stock] = (await overviewOf(api)).apps;
	if (!orders || !stock) throw new Error("The demo has no test apps");
	const app = async (id: string) => {
		const found = (await overviewOf(api)).apps.find((one) => one.id === id);
		if (!found) throw new Error("The app is gone");
		return found;
	};
	return { api, app, orders: orders.id, stock: stock.id };
}

async function overviewOf(api: AppRouterClient) {
	const overview = await api.overview({});
	if (!overview) throw new Error("This visitor has no sandbox");
	return overview;
}

async function until(seconds: number, ok: () => Promise<boolean>) {
	const start = Date.now();
	while (Date.now() - start < seconds * 1000) {
		if (await ok()) return true;
		await Bun.sleep(500);
	}
	return false;
}

const statusOf = (call: Promise<unknown>) =>
	call.then(
		() => 200,
		(error) => error.status as number,
	);

type Visitor = Awaited<ReturnType<typeof visitor>>;

/** The alerts, oldest first, and how long after the first failure each came. */
async function showAlerts(who: string, { api }: Visitor) {
	const [outage] = await api.outages({});
	const alerts = (await api.alerts({})).reverse();
	for (const { created_at, text } of alerts) {
		const after = (created_at - (outage?.started_at ?? 0)) / 1000;
		console.log(`       ${who} after ${after.toFixed(1)} s: ${text}`);
	}
	check(
		`${who}: every alert says it is a test`,
		alerts.every(({ text }) => text.startsWith("[Sped-up test]")),
	);
	check(`${who}: the outage is marked too`, outage?.sped_up === 1);
	return alerts.map(({ kind }) => kind);
}

async function untilRetriesStop() {
	const me = await visitor();
	await me.api.setSpeed({ spedUp: true });
	await me.api.setMode({ app: me.orders, mode: "fail" });
	const sent = Date.now();
	await me.api.sendSamples({ count: 10 });
	const locked = await until(10, async () => {
		return Boolean((await me.app(me.orders)).failing_since);
	});
	check(
		"stays down: the speed is locked",
		locked && (await statusOf(me.api.setSpeed({ spedUp: false }))) === 409,
	);
	const stopped = await until(120, async () => {
		return (await me.app(me.orders)).needs_you === 10;
	});
	const seconds = ((Date.now() - sent) / 1000).toFixed(1);
	check("stays down: retries stop for all 10", stopped, `${seconds} s`);
	check(
		"stays down: the healthy app has all 10",
		(await me.app(me.stock)).waiting === 0,
	);
	await until(20, async () => (await me.api.alerts({})).length >= 3);
	const kinds = await showAlerts("stays down", me);
	check(
		"stays down: alert, reminder, retries stopped",
		["failing", "still_failing", "retries_stopped"].every((kind) =>
			kinds.includes(kind),
		),
		kinds,
	);
}

async function untilRecovery() {
	const me = await visitor();
	await me.api.setSpeed({ spedUp: true });
	await me.api.setMode({ app: me.orders, mode: "slow" });
	const { saved } = await me.api.sendSamples({ count: 10 });
	await until(40, async () => (await me.api.alerts({})).length > 0);
	const { last_failure } = await me.app(me.orders);
	check(
		"recovers: says why",
		last_failure === "No reply within 3 seconds",
		last_failure,
	);
	await me.api.setMode({ app: me.orders, mode: "ok" });
	const back = Date.now();
	const arrived = await until(40, async () => {
		return (await me.app(me.orders)).waiting === 0;
	});
	const seconds = ((Date.now() - back) / 1000).toFixed(1);
	check("recovers: everything arrives by itself", arrived, `${seconds} s`);
	const events = await Promise.all(saved.map((id) => me.api.event({ id })));
	const answered = events.map(
		({ attempts }) =>
			attempts.filter((a) => a.app_id === me.orders && a.http_status === 200)
				.length,
	);
	check(
		"recovers: one good answer per event",
		answered.every((n) => n === 1),
	);
	await until(40, async () => {
		return (await me.api.alerts({})).some((one) => one.kind === "recovered");
	});
	const kinds = await showAlerts("recovers", me);
	check("recovers: told that it is back", kinds.includes("recovered"), kinds);
	const unlocked = await until(30, async () => {
		return (await statusOf(me.api.setSpeed({ spedUp: false }))) === 200;
	});
	check("recovers: the speed can be changed again", unlocked);
}

async function wrongSecret() {
	const me = await visitor();
	const { secret } = await me.api.sendWrong({});
	const [held] = await me.api.held({});
	check("held: the event is kept", Boolean(held));
	check("held: the setup says so", (await me.api.setup({})).last?.held === 1);
	await me.api.setSecret({ secret });
	const triesOf = async () =>
		(await me.api.event({ id: held?.id ?? "" })).attempts;
	const arrived = await until(30, async () => {
		return (await triesOf()).filter((a) => a.http_status === 200).length >= 2;
	});
	await Bun.sleep(3000);
	const tries = await triesOf();
	check(
		"held: with the right secret both apps get it, once",
		arrived && tries.length === 2,
		tries.length,
	);
	check("held: nothing is held now", (await me.api.held({})).length === 0);

	await me.api.chooseSender({ app: me.stock, sender: "stripe", on: false });
	const [id] = (await me.api.sendSamples({ count: 1 })).saved;
	const { deliveries } = await me.api.event({ id: id ?? "" });
	check(
		"an app that left Stripe gets no new orders",
		deliveries.length === 1 && deliveries[0]?.app_id === me.orders,
	);
}

await Promise.all([untilRetriesStop(), untilRecovery(), wrongSecret()]);
console.log(failed ? "FAILED" : "PASSED");
process.exit(failed ? 1 : 0);
