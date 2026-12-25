import { clearHeld, listHeld, setSecret } from "./setup";

/**
 * Until Mint has a Setup page: change Stripe's signing secret, or look at and
 * delete held events. It asks for the secret, so it never ends up in your
 * shell's history.
 * Usage: SETUP_KEY=... bun scripts/sender.ts <intake url> <secret|held|clear>
 */
const what = process.argv[3];

if (what === "secret") {
	const secret = prompt("New signing secret from Stripe:");
	if (!secret) process.exit(1);
	await setSecret(secret);
	const { length } = await listHeld();
	console.log(`Changed. ${length} held events are being checked again.`);
} else if (what === "held" || what === "clear") {
	const held = await listHeld();
	console.table(
		held.map((event) => ({
			arrived: new Date(event.received_at).toLocaleString(),
			"claims to be": event.event_id,
			reason: event.checking ? "being checked" : event.held_reason,
			bytes: event.held_size,
		})),
	);
	const checked = held.filter((event) => !event.checking);
	if (what === "clear" && checked.length > 0) {
		const answer = prompt(
			`Delete these ${checked.length} events for good? This can't be undone. Type "delete":`,
		);
		if (answer !== "delete") {
			console.log("Nothing was deleted.");
			process.exit(1);
		}
		const deleted = await clearHeld(checked.map((event) => event.id));
		console.log(`Deleted ${deleted}.`);
	}
} else {
	console.error("Say what to do: secret, held or clear.");
	process.exit(1);
}
