import { NORMAL } from "@mint/senders/timing";

import type { Alerts } from "./alerts";
import type { HeldEvents } from "./held";
import type { Outages } from "./outages";
import type { Sender } from "./sender";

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
	const nextAlert = await runAlerts(
		() => outages.check(clock()),
		alerts,
		inBackground,
		clock,
	);
	return earliest(nextSend, nextAlert);
}

/** Checks one batch of a sender's held events again, then tells someone. */
export async function runHeldBatch({
	held,
	alerts,
	wakeApps,
	inBackground,
	clock = Date.now,
}: {
	held: HeldEvents;
	alerts: Alerts;
	/** Only makes delivery start sooner. The one-minute check also does it. */
	wakeApps: (appIds: string[]) => Promise<void>;
	inBackground: (work: Promise<void>) => void;
	clock?: () => number;
}) {
	const appIds = await held.recheck(clock());
	if (appIds !== null) {
		if (appIds.length > 0) await wakeApps(appIds);
		return clock();
	}
	return runAlerts(
		async () => {
			await held.check(clock());
			return null;
		},
		alerts,
		inBackground,
		clock,
	);
}

/** Never throws: a problem with alerts must not stop events. */
async function runAlerts(
	check: () => Promise<number | null>,
	alerts: Alerts,
	inBackground: (work: Promise<void>) => void,
	clock: () => number,
) {
	try {
		const next = await check();
		const due = await alerts.claimDue();
		inBackground(
			alerts
				.send(due.alerts)
				.catch((error) => console.error("Could not send an alert", error)),
		);
		return earliest(next, due.next);
	} catch (error) {
		console.error("Could not check for alerts", error);
		return clock() + NORMAL.probeEvery;
	}
}

function earliest(...times: (number | null)[]) {
	const known = times.filter((time) => time !== null);
	return known.length > 0 ? Math.min(...known) : null;
}
