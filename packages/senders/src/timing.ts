const SECOND = 1000;
const MINUTE = 60 * SECOND;

export type Timing = typeof NORMAL;

export const NORMAL = {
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
	/** How long an app has been failing when we send an alert, and the reminder. */
	alertAfter: 10 * MINUTE,
	remindAfter: 60 * MINUTE,
	/** The longest the recovery message waits for the backlog. */
	settleWithin: 5 * MINUTE,
	/** An event that keeps failing while others get through. */
	stuckAfter: 10 * MINUTE,
	/** Between two groups of replayed events. */
	replayEvery: 1 * SECOND,
};

/**
 * To see a day of retries and alerts in a minute. Only the waits are different:
 * the code is the same. Cloudflare can fire alarms many seconds late, so these
 * times are approximate.
 */
export const SPED_UP: Timing = {
	retryAfter: [2 * SECOND, 3 * SECOND, 5 * SECOND, 10 * SECOND],
	giveUpAfter: 60 * SECOND,
	replyWithin: 3 * SECOND,
	claimFor: 15 * SECOND,
	probeEvery: 5 * SECOND,
	outageAfter: 3 * SECOND,
	alertAfter: 10 * SECOND,
	remindAfter: 30 * SECOND,
	settleWithin: 20 * SECOND,
	stuckAfter: 10 * SECOND,
	replayEvery: 1 * SECOND,
};

/** `spedUp` as the database has it: 0 or 1. */
export const timingFor = (spedUp: number) => (spedUp ? SPED_UP : NORMAL);
