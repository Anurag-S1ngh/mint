import { readApps, sendEvents, setApp, waitFor } from "./mint";
import { previewReplay, replayProgress, startReplay } from "./setup";

/**
 * Replays 20 delivered events, breaks the app partway, brings it back, and
 * checks that each arrives once more. Takes about a minute and a half.
 * Usage: INTAKE_KEY=... SETUP_KEY=... STRIPE_WEBHOOK_SECRET=... \
 *   bun scripts/check-replay-outage.ts <intake url>
 */
const EVENTS = 20;
const NEW_EVENTS = 40;
const run = `down${Date.now()}`;
const checks: Record<string, boolean> = {};

const progress = async (id: string) => (await replayProgress(id)).apps[0];

try {
	await setApp("steady", "ok");
	await setApp("switchable", "ok");
	await sendEvents(run, EVENTS);
	const ready = await waitFor(30, async () => {
		const row = (await readApps(run))("switchable", "delivered");
		return row?.deliveries === EVENTS;
	});
	if (!ready) throw new Error("The first deliveries didn't finish.");

	const choice = {
		events: Array.from({ length: EVENTS }, (_, i) => `evt_${run}_${i}`),
		apps: ["switchable"],
	};
	const id = crypto.randomUUID();
	await startReplay(id, choice, (await previewReplay(choice)).total);
	// The switch works at once, so some must have arrived before the app breaks.
	await waitFor(30, async () => ((await progress(id))?.delivered ?? 0) > 0);
	await setApp("switchable", "fail");
	const paused = await waitFor(60, async () => {
		const row = (await readApps(run))("switchable", "waiting");
		return row?.paused === 1 && row;
	});
	const during = await progress(id);
	console.log("While the app is down", {
		paused: paused !== undefined,
		...during,
	});
	checks["part of the replay arrived before the app broke"] =
		during !== undefined && during.delivered > 0 && during.delivered < EVENTS;
	// Only the replay was being sent, so these are replayed events that failed.
	checks["then replayed events failed and the app was paused"] =
		paused !== undefined && during !== undefined && during.trying > 0;
	await sendEvents(`${run}new`, NEW_EVENTS);

	await setApp("switchable", "ok");
	const broughtBack = Date.now();
	const recovered = await waitFor(120, async () => {
		const row = await progress(id);
		return row?.delivered === EVENTS && row;
	});
	const after = (await readApps(run))("switchable", "delivered");
	const newOnes = await waitFor(20, async () => {
		const row = (await readApps(`${run}new`))("switchable", "delivered");
		return row?.deliveries === NEW_EVENTS && row;
	});
	console.log("After bringing it back", {
		...recovered?.result,
		allDeliveredAfterSeconds: Math.round((Date.now() - broughtBack) / 1000),
		tries: after?.attempts,
		arrivals: after?.confirmed,
		newEventArrivals: newOnes?.result.confirmed,
	});
	checks["all of the replay arrived"] = recovered !== undefined;
	// Once at first, and once from the replay.
	checks["each arrived exactly once more"] = after?.confirmed === EVENTS * 2;
	checks["each new event arrived once"] =
		newOnes?.result.confirmed === NEW_EVENTS;
	checks["the other app got nothing extra"] =
		(await readApps(run))("steady", "delivered")?.attempts === EVENTS;
} finally {
	// A failing app left behind would send a real alert.
	await setApp("switchable", "ok");
}

console.log(checks);
const passed = Object.values(checks).every(Boolean);
console.log(passed ? "PASSED" : "FAILED");
process.exit(passed ? 0 : 1);
