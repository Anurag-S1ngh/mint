/**
 * Acts as visitors of the real site: two demos, a phone with the private link,
 * the switch on a test app and 100 events. Takes about a minute.
 *
 *   bun scripts/check-sandboxes.ts http://localhost:3001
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

/** One browser: it keeps its cookie and never shows it. */
function browser() {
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
	return api;
}

const statusOf = (call: Promise<unknown>) =>
	call.then(
		() => 200,
		(error) => error.status as number,
	);

async function overviewOf(api: AppRouterClient) {
	const overview = await api.overview({});
	if (!overview) throw new Error("This visitor has no sandbox");
	return overview;
}

async function until(
	what: string,
	seconds: number,
	ok: () => Promise<boolean>,
) {
	const start = Date.now();
	while (Date.now() - start < seconds * 1000) {
		if (await ok()) {
			check(what, true, `${((Date.now() - start) / 1000).toFixed(1)} s`);
			return;
		}
		await Bun.sleep(300);
	}
	check(what, false, `not within ${seconds} s`);
}

const page = await fetch(site);
check("the site opens", page.ok && (await page.text()).includes('id="app"'));
check("so does the address of a link", (await fetch(`${site}/open`)).ok);

const [mine, other] = [browser(), browser()];
check(
	"nothing without a sandbox",
	(await mine.overview({})) === null &&
		(await statusOf(mine.events({}))) === 401,
);
await Promise.all([mine.start({}), other.start({})]);
const [orders, stock] = (await overviewOf(mine)).apps;
if (!orders || !stock) throw new Error("The demo has no test apps");

const oneEvent = async () => {
	const reply = await mine.sendSamples({ count: 1 });
	const id = reply.saved[0];
	if (!id) throw new Error(`Not saved: ${reply.error}`);
	return id;
};
const triesOf = async (event: string, app: string) =>
	(await mine.event({ id: event })).attempts.filter((a) => a.app_id === app);
/** The first answer the app gave to an event sent right after the switch. */
const firstAnswer = async (event: string) => {
	for (let i = 0; i < 60; i++) {
		const [first] = await triesOf(event, orders.id);
		if (first?.finished_at) return first.http_status;
		await Bun.sleep(250);
	}
	return "no answer";
};

for (const [mode, expected] of [
	["ok", 200],
	["fail", 500],
	["ok", 200],
	["fail", 500],
	["ok", 200],
	["slow", null],
	["ok", 200],
] as const) {
	await mine.setMode({ app: orders.id, mode });
	const answer = await firstAnswer(await oneEvent());
	check(`the very next event follows "${mode}"`, answer === expected, answer);
}

console.log("100 events while one app fails");
await mine.setMode({ app: orders.id, mode: "fail" });
const started = Date.now();
const sent = await Promise.all(
	Array.from({ length: 10 }, () => mine.sendSamples({ count: 10 })),
);
const saved = sent.flatMap((reply) => reply.saved);
check(
	"all 100 saved",
	new Set(saved).size === 100,
	`${((Date.now() - started) / 1000).toFixed(1)} s`,
);
const app = async (id: string) =>
	(await overviewOf(mine)).apps.find((one) => one.id === id);
await until("the healthy app has everything", 30, async () => {
	return (await app(stock.id))?.waiting === 0;
});
await until("the failing app is paused", 30, async () => {
	return Boolean((await app(orders.id))?.paused_at);
});
await mine.setMode({ app: orders.id, mode: "ok" });
await until("back to succeed: it catches up", 60, async () => {
	return (await app(orders.id))?.waiting === 0;
});

const outages = await mine.outages({});
check("the outage is in its own sandbox", outages.length > 0, outages.length);

const choice = { apps: [stock.id], events: saved.slice(0, 5) };
const preview = await mine.previewReplay({ choice });
const replay = { id: crypto.randomUUID(), choice, expected: preview.total };
await mine.startReplay(replay);
await until("5 events sent again", 20, async () => {
	const { apps } = await mine.replay({ id: replay.id });
	return apps[0]?.delivered === 5;
});

console.log("The other visitor tries with the first one's IDs");
const event = saved[0] ?? "";
check("read an event", (await statusOf(other.event({ id: event }))) === 404);
check(
	"flip a switch",
	(await statusOf(other.setMode({ app: orders.id, mode: "fail" }))) === 404,
);
check(
	"read a replay",
	(await statusOf(other.replay({ id: replay.id }))) === 404,
);
check(
	"stop a replay",
	(await statusOf(other.stopReplay({ id: replay.id }))) === 404,
);
check(
	"send events again",
	(await statusOf(
		other.startReplay({ ...replay, id: crypto.randomUUID() }),
	)) === 400,
);
check("sees no events", (await other.events({})).length === 0);
check("sees no outages", (await other.outages({})).length === 0);

const phone = browser();
const link = await mine.makeLink({});
await phone.open({ ...link, leaveCurrent: false });
check(
	"the private link opens the same sandbox",
	(await overviewOf(phone)).apps[0]?.id === orders.id,
);
await mine.makeLink({});
check(
	"a new link turns off the old one",
	(await statusOf(browser().open({ ...link, leaveCurrent: false }))) === 404,
);
const foreign = await fetch(`${site}/rpc/start`, {
	method: "POST",
	headers: { origin: "https://example.com" },
});
check("another site is refused", foreign.status === 403, foreign.status);

console.log(failed ? "FAILED" : "PASSED");
process.exit(failed ? 1 : 0);
