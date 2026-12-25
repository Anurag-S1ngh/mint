import { readApps, sendEvents, setApp, waitFor } from "./mint";
import { clearHeld, listHeld, setSecret } from "./setup";

/**
 * Sends events signed with a secret Mint doesn't have yet, as if it was changed in
 * Stripe first. Then changes it in Mint. It removes its own fakes and puts the
 * original secret back.
 * Usage: INTAKE_KEY=... SETUP_KEY=... STRIPE_WEBHOOK_SECRET=... \
 *   bun scripts/check-held.ts <intake url>
 */
const EVENTS = Number(process.env.EVENTS ?? 60);
const FAKES = 3;
const original = process.env.STRIPE_WEBHOOK_SECRET ?? "";
const changed = `whsec_${crypto.randomUUID()}`;
const run = `held${Date.now()}`;
const mine = async () =>
	(await listHeld()).filter((event) => event.event_id?.includes(run));
const checks: Record<string, boolean> = {};

await setApp("steady", "ok");
await setApp("switchable", "ok");
// One of them comes twice.
const accepted =
	(await sendEvents(run, EVENTS, 0, changed)) +
	(await sendEvents(run, 1, 0, changed));
const held = await mine();
console.log("Before Mint has the new secret", { accepted, held: held.length });
checks["every event was saved and held"] =
	accepted === EVENTS + 1 && held.length === EVENTS + 1;
const early = await readApps(run);
checks["nothing was delivered"] =
	!early("steady", "delivered") && !early("steady", "waiting");
if (process.argv[3] === "wait-for-alert") await Bun.sleep(65_000);

const fixed = Date.now();
await setSecret(changed);
await sendEvents(`${run}fake`, FAKES, 0, "whsec_fake");

const done = await waitFor(90, async () => {
	const app = await readApps(run);
	const [steady, switchable] = [
		app("steady", "delivered"),
		app("switchable", "delivered"),
	];
	return (
		steady?.deliveries === EVENTS &&
		switchable?.deliveries === EVENTS && { steady, switchable }
	);
});
const left = await waitFor(70, async () => {
	const held = await mine();
	return held.length === FAKES && held.every((e) => !e.checking) && held;
});
console.log("After fixing it", {
	delivered: done?.result.steady.deliveries,
	attempts: done?.result.steady.attempts,
	lastAfterSeconds:
		((done?.result.steady.last_delivered_at ?? 0) - fixed) / 1000,
	stillHeld: left?.result.length,
});
checks["each was delivered once to both apps"] =
	done?.result.steady.attempts === EVENTS &&
	done.result.switchable.attempts === EVENTS;
checks["only the fakes are still held"] = left !== undefined;
const deleted = await clearHeld((left?.result ?? []).map((event) => event.id));
checks["clearing deleted only the fakes"] =
	deleted === FAKES && (await mine()).length === 0;

await setSecret(original);

console.log(checks);
const passed = Object.values(checks).every(Boolean);
console.log(passed ? "PASSED" : "FAILED");
process.exit(passed ? 0 : 1);
