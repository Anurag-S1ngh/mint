import type { Alerts } from "./alerts";
import type { Outages } from "./outages";
import type { Sender } from "./sender";
import { TIMING } from "./timing";

/**
 * Sends one batch of events, then sees whether anyone should be told anything.
 * Returns when to run again, or null.
 */
export async function runBatch({
	sender,
	outages,
	alerts,
	inBackground,
	clock = Date.now,
}: {
	sender: Sender;
	outages: Outages;
	alerts: Alerts;
	/** Slack being slow must not hold up the next batch. */
	inBackground: (work: Promise<void>) => void;
	clock?: () => number;
}) {
	const nextSend = await sender.run();
	const times = [nextSend];
	try {
		times.push(await outages.check(clock()));
		const due = await alerts.claimDue();
		times.push(due.next);
		inBackground(
			alerts
				.send(due.alerts)
				.catch((error) => console.error("Could not send an alert", error)),
		);
	} catch (error) {
		// A problem with alerts must never stop events from being delivered.
		console.error("Could not check for outages", error);
		times.push(clock() + TIMING.probeEvery);
	}
	const known = times.filter((time) => time !== null);
	return known.length > 0 ? Math.min(...known) : null;
}
