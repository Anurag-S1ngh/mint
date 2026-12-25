import { readApps, sendEvents, setApp, waitFor } from "./mint";
import {
	previewReplay,
	replayProgress,
	startReplay,
	stopReplay,
} from "./setup";

/**
 * Delivers made-up events, sends them all again while new ones arrive, and stops
 * a second replay halfway.
 * Usage: INTAKE_KEY=... SETUP_KEY=... STRIPE_WEBHOOK_SECRET=... \
 *   bun scripts/check-replay.ts <intake url>
 */
const EVENTS = Number(process.env.EVENTS ?? 100);
const run = `rep${Date.now()}`;
const checks: Record<string, boolean> = {};

await setApp("steady", "ok");
await setApp("switchable", "ok");
const from = Date.now() - 60_000;
await sendEvents(run, EVENTS, 1000);
const ready = await waitFor(30, async () => {
	const app = await readApps(run);
	return (
		app("steady", "delivered")?.deliveries === EVENTS &&
		app("switchable", "delivered")?.deliveries === EVENTS
	);
});
if (!ready) {
	console.error("The first deliveries didn't finish. Is the secret right?");
	process.exit(1);
}

const events = Array.from({ length: EVENTS }, (_, i) => `evt_${run}_${i}`);
const range = { from, to: Date.now() + 60_000, apps: ["steady"] };
const undelivered = await previewReplay(range);
checks["a time range leaves out what was delivered"] =
	undelivered.apps[0]?.neverDelivered === 0 &&
	(undelivered.apps[0]?.leftOutDelivered ?? 0) >= EVENTS;

const choice = { events, apps: ["steady"] };
const preview = await previewReplay(choice);
const id = crypto.randomUUID();
const started = Date.now();
// Twice at once, as with a double click.
await Promise.all([
	startReplay(id, choice, preview.total),
	startReplay(id, choice, preview.total),
]);
await Bun.sleep(2000);
await sendEvents(`${run}new`, 20, 5000);
const done = await waitFor(EVENTS / 5 + 60, async () => {
	const app = (await replayProgress(id)).apps[0];
	return app?.delivered === EVENTS && app;
});
const seconds = (Date.now() - started) / 1000;
const after = (await readApps(run))("steady", "delivered");
const during = await waitFor(10, async () => {
	const row = (await readApps(`${run}new`))("steady", "delivered");
	return row?.deliveries === 20 && row;
});
console.log("Sent again", {
	previewed: preview.total,
	delivered: done?.result.delivered,
	seconds,
	perSecond: Number((EVENTS / seconds).toFixed(1)),
	triesPerEvent: (after?.attempts ?? 0) / EVENTS,
	sameIdConfirmedByTheApp: after?.confirmed,
	newEventsSlowestMs: during?.result.slowest_ms,
});
checks["each was sent again exactly once"] = after?.attempts === EVENTS * 2;
checks["the old tries are still there, with the same event ID"] =
	after?.confirmed === EVENTS * 2;
checks["at most 5 a second"] = seconds >= EVENTS / 5 - 1;
checks["the other app got nothing"] =
	(await readApps(run))("switchable", "delivered")?.attempts === EVENTS;
checks["new events didn't wait for the replay"] =
	(during?.result.slowest_ms ?? Number.POSITIVE_INFINITY) < 1000;

const second = crypto.randomUUID();
await startReplay(second, choice, (await previewReplay(choice)).total);
await Bun.sleep(3000);
await stopReplay(second);
await Bun.sleep(3000);
const stopped = (await replayProgress(second)).apps[0];
console.log("Stopped after 3 seconds", stopped);
checks["stopping keeps the rest from being sent"] =
	stopped !== undefined &&
	stopped.cancelled > 0 &&
	stopped.delivered + stopped.cancelled === EVENTS;

console.log(checks);
const passed = Object.values(checks).every(Boolean);
console.log(passed ? "PASSED" : "FAILED");
process.exit(passed ? 0 : 1);
