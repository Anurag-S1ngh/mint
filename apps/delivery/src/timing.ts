import { ALERT_AFTER, REMIND_AFTER } from "@mint/senders/timing";

const SECOND = 1000;
const MINUTE = 60 * SECOND;

export const TIMING = {
	/** Waits after each failure. The last one repeats. */
	retryAfter: [
		10 * SECOND,
		30 * SECOND,
		1 * MINUTE,
		2 * MINUTE,
		5 * MINUTE,
		15 * MINUTE,
	],
	giveUpAfter: 24 * 60 * MINUTE,
	replyWithin: 10 * SECOND,
	/** Longer than a reply can take, so a live request is never sent twice. */
	claimFor: 60 * SECOND,
	probeEvery: 1 * MINUTE,
	/** Shorter problems are not worth an outage report. */
	outageAfter: 1 * MINUTE,
	alertAfter: ALERT_AFTER,
	remindAfter: REMIND_AFTER,
	/** The longest the recovery message waits for the backlog. */
	settleWithin: 5 * MINUTE,
	/** An event that keeps failing while others get through. */
	stuckAfter: 10 * MINUTE,
	/** Between two groups of `REPLAY_PER_SECOND` replayed events. */
	replayEvery: 1 * SECOND,
};

/** Per app, so an old backlog doesn't flood it. */
export const REPLAY_PER_SECOND = 5;

/** Different events that must fail in a row before the app is paused. */
export const PAUSE_AFTER = 5;

export const FULL_SPEED = 6;

/** 1, 2, 4, 6: how many requests at once as a recovering app keeps up. */
export function nextSendLimit(limit: number) {
	return Math.min(limit * 2, FULL_SPEED);
}

export function nextRetryAt(attempts: number, createdAt: number, now: number) {
	const { retryAfter, giveUpAfter } = TIMING;
	const wait = retryAfter[attempts - 1] ?? retryAfter.at(-1) ?? 0;
	// The last try lands exactly on the deadline instead of after it.
	return Math.min(now + wait, createdAt + giveUpAfter);
}
