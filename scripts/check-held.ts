import { readApps, sendEvents, setApp, waitFor } from "./mint";
import { clearHeld, listHeld, setSecret } from "./setup";

/**
 * Changes the secret to a wrong one, sends events that get held, and fixes it.
 * It ends with the secret it was given and removes its own fakes.
 * Usage: INTAKE_KEY=... SETUP_KEY=... STRIPE_WEBHOOK_SECRET=... \
 *   bun scripts/check-held.ts <intake url>
 */
const EVENTS = 60;
const FAKES = 3;
const right = process.env.STRIPE_WEBHOOK_SECRET ?? "";
const wrong = `whsec_${crypto.randomUUID()}`;
const run = `held${Date.now()}`;
const mine = async () =>
	(await listHeld()).filter((event) => event.event_id?.includes(run));
const checks: Record<string, boolean> = {};

await setApp("steady", "ok");
await setApp("switchable", "ok");
try {
	await setSecret(wrong);
	// One of them comes twice.
	const accepted = (await sendEvents(run, EVENTS)) + (await sendEvents(run, 1));
	const held = await mine();
	console.log("With a wrong secret", { accepted, held: held.length });
	checks["every event was saved and held"] =
		accepted === EVENTS + 1 && held.length === EVENTS + 1;
	const early = await readApps(run);
	checks["nothing was delivered"] =
		!early("steady", "delivered") && !early("steady", "waiting");
	if (process.argv[3] === "wait-for-alert") await Bun.sleep(65_000);
} finally {
	await setSecret(right);
}
const fixed = Date.now();
await sendEvents(`${run}fake`, FAKES, 0, wrong);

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

console.log(checks);
const passed = Object.values(checks).every(Boolean);
console.log(passed ? "PASSED" : "FAILED");
process.exit(passed ? 0 : 1);
