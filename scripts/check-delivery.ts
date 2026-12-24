import { readApps, sendEvents, setApp, waitFor } from "./mint";

/**
 * Sends one event to a healthy and a failing app, then 100 events while one app
 * is down, and brings it back. Takes about a minute and a half.
 * Usage: INTAKE_KEY=... STRIPE_WEBHOOK_SECRET=... bun scripts/check-delivery.ts <intake url>
 */
const EVENTS = 100;
const run = `out${Date.now()}`;
const checks: Record<string, boolean> = {};

await setApp("steady", "ok");
await setApp("switchable", "fail");
await setApp("shopify-only", "ok");
// Let the previous run's recovery finish, or its events would mix in.
await Bun.sleep(1000);

const one = `one${Date.now()}`;
await sendEvents(one, 1);
const healthy = await waitFor(10, async () =>
	(await readApps(one))("steady", "delivered"),
);
const failing = (await readApps(one))("switchable", "waiting");
console.log("One event, one healthy and one failing app", {
	healthyDeliveredAfterMs: healthy?.result.slowest_ms,
	failingApp: failing?.status,
});
checks["healthy app got it while the other failed"] =
	healthy !== undefined && failing !== undefined;

const accepted = await sendEvents(run, EVENTS, 10_000);
const steady = await waitFor(20, async () => {
	const row = (await readApps(run))("steady", "delivered");
	return row?.deliveries === EVENTS && row;
});
const during = (await readApps(run))("switchable", "waiting");
console.log(`${EVENTS} events in 10 seconds while one app is down`, {
	accepted,
	healthyAppDelivered: steady?.result.deliveries,
	healthyAppSlowestMs: steady?.result.slowest_ms,
	brokenAppWaiting: during?.deliveries,
	brokenAppPaused: during?.paused === 1,
	brokenAppAttempts: during?.attempts,
});
checks["every event was accepted"] = accepted === EVENTS;
checks["healthy app got all of them"] = steady !== undefined;
checks["failing app was paused with all of them waiting"] =
	during?.paused === 1 && during.deliveries === EVENTS;

await setApp("switchable", "ok");
const broughtBack = Date.now();
const recovered = await waitFor(100, async () => {
	const row = (await readApps(run))("switchable", "delivered");
	return row?.deliveries === EVENTS && row;
});
console.log("After bringing it back", {
	delivered: recovered?.result.deliveries,
	confirmedByTheApp: recovered?.result.confirmed,
	attempts: recovered?.result.attempts,
	allDeliveredAfterSeconds: recovered
		? Math.round(
				((recovered.result.last_delivered_at ?? 0) - broughtBack) / 1000,
			)
		: "not within 100",
});
checks["all of them arrived after recovery"] =
	recovered?.result.confirmed === EVENTS;

const uninvited = await readApps(run);
checks["app that chose another sender got none"] = (
	["waiting", "delivered", "needs_you"] as const
).every((status) => !uninvited("shopify-only", status));

console.log(checks);
const passed = Object.values(checks).every(Boolean);
console.log(passed ? "PASSED" : "FAILED");
process.exit(passed ? 0 : 1);
