import type { Timing } from "@mint/senders/timing";

/** Per app, so an old backlog doesn't flood it. */
export const REPLAY_PER_SECOND = 5;

/** Different events that must fail in a row before the app is paused. */
export const PAUSE_AFTER = 5;

export const FULL_SPEED = 6;

/** 1, 2, 4, 6: how many requests at once as a recovering app keeps up. */
export function nextSendLimit(limit: number) {
	return Math.min(limit * 2, FULL_SPEED);
}

export function nextRetryAt(
	{ retryAfter, giveUpAfter }: Timing,
	attempts: number,
	createdAt: number,
	now: number,
) {
	const wait = retryAfter[attempts - 1] ?? retryAfter.at(-1) ?? 0;
	// The last try lands exactly on the deadline instead of after it.
	return Math.min(now + wait, createdAt + giveUpAfter);
}
