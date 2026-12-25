import { timingFor } from "@mint/senders/timing";

import type { Outages } from "./outages";
import { type Fetcher, type Outcome, send } from "./send";
import type { App, Claimed, Store } from "./store";
import {
	FULL_SPEED,
	nextRetryAt,
	nextSendLimit,
	REPLAY_PER_SECOND,
} from "./timing";

/** One run may make 50 outgoing requests on the free plan. */
const MAX_SENDS_PER_RUN = 40;

/**
 * Sends one app's waiting events. The database holds all the state, so a crash
 * at any point loses nothing: the claim runs out and the event is sent again.
 */
export class Sender {
	private nudged = Promise.withResolvers<void>();
	private lastSettled: Promise<void> = Promise.resolve();

	constructor(
		private store: Store,
		private outages: Outages,
		private fetcher: Fetcher = (url, init) => fetch(url, init),
		private clock: () => number = Date.now,
		private sleep: (ms: number) => Promise<unknown> = (ms) =>
			new Promise((resolve) => setTimeout(resolve, ms)),
	) {}

	/** Tells a run in progress that something new is waiting. */
	nudge() {
		this.nudged.resolve();
	}

	/** Sends everything that is due. Returns when to run again, or null. */
	async run() {
		const app = await this.store.loadApp();
		if (!app) return null;

		const inFlight = new Set<Promise<void>>();
		let sent = 0;
		try {
			while (true) {
				this.nudged = Promise.withResolvers();
				const room = MAX_SENDS_PER_RUN - sent;
				const nextReplay = await this.startReplays(app);
				const claimed = await this.claim(app, inFlight.size, room);
				sent += claimed.length;
				for (const delivery of claimed) {
					const work = this.deliver(app, delivery).finally(() =>
						inFlight.delete(work),
					);
					inFlight.add(work);
				}
				if (inFlight.size === 0) {
					if (nextReplay === null || room === 0) break;
					// Not an alarm: Cloudflare can fire those many seconds late.
					const wait = Math.max(0, nextReplay - this.clock());
					await Promise.race([this.sleep(wait), this.nudged.promise]);
					continue;
				}
				await Promise.race([...inFlight, this.nudged.promise]);
			}
		} finally {
			await Promise.allSettled(inFlight);
		}
		// This run is full, so the replay goes straight on in the next one.
		if (app.replaying && app.paused_at === null) return this.clock();
		return this.store.nextDueAt(app);
	}

	/** Returns when the next replayed events may start, or null. */
	private async startReplays(app: App) {
		if (!app.replaying) return null;
		const timing = timingFor(app.sped_up);
		const now = this.clock();
		const paused = app.paused_at !== null;
		if (now >= app.replay_next_at) {
			const count = paused ? 1 : REPLAY_PER_SECOND;
			const { more } = await this.store.startReplays(
				timing,
				count,
				paused,
				now,
			);
			// Also when newer events went first: then we look again after a while.
			app.replay_next_at = now + timing.replayEvery;
			app.replaying = more ? 1 : 0;
		}
		return app.replaying && !paused ? app.replay_next_at : null;
	}

	private async claim(app: App, inFlight: number, room: number) {
		const timing = timingFor(app.sped_up);
		const now = this.clock();
		if (app.paused_at !== null) {
			const tooEarly = now < (app.next_probe_at ?? 0);
			if (inFlight > 0 || room === 0 || tooEarly) return [];
			app.next_probe_at = now + timing.probeEvery;
			return this.store.claimProbe(timing, now);
		}
		const limit = Math.min(app.send_limit - inFlight, room);
		return limit > 0 ? this.store.claimDue(timing, limit, now) : [];
	}

	private async deliver(app: App, delivery: Claimed) {
		const outcome = await send(
			{
				id: delivery.eventId,
				attempt: delivery.attempt,
				url: app.url,
				secret: app.secret,
				contentType: delivery.headers["content-type"] ?? "application/json",
				body: delivery.body,
				replyWithin: timingFor(app.sped_up).replyWithin,
			},
			this.fetcher,
			this.clock(),
		);
		// One at a time, so two replies can't both change the app's health.
		const settled = this.lastSettled.then(() =>
			outcome.delivered
				? this.succeeded(app, delivery, outcome)
				: this.failed(app, delivery, outcome),
		);
		this.lastSettled = settled.catch(() => {});
		await settled;
	}

	private async succeeded(app: App, delivery: Claimed, outcome: Outcome) {
		const now = this.clock();
		const statements = this.store.delivered(delivery, outcome, now);
		if (app.failing_since !== null || app.paused_at !== null) {
			// First, while everything that was held up still counts as waiting.
			statements.unshift(...this.outages.onRecovery(app, now));
			statements.push(this.store.release(app.paused_at !== null, now));
			app.failing_since = null;
			app.last_failure = null;
			app.paused_at = null;
			app.next_probe_at = null;
			app.send_limit = 1;
			statements.push(this.store.saveHealth(app));
		} else if (app.send_limit < FULL_SPEED) {
			app.send_limit = nextSendLimit(app.send_limit);
			statements.push(this.store.saveHealth(app));
		}
		await this.store.save(statements);
	}

	private async failed(app: App, delivery: Claimed, outcome: Outcome) {
		const timing = timingFor(app.sped_up);
		const now = this.clock();
		const givingUp = now >= delivery.createdAt + timing.giveUpAfter;
		const retryAt = givingUp
			? null
			: nextRetryAt(timing, delivery.attemptsThisTime, delivery.createdAt, now);
		const statements = this.store.failed(delivery, outcome, retryAt, now);

		if (app.paused_at !== null) {
			statements.push(
				this.store.giveUpOnOld(timing, now),
				this.outages.onStopped(now),
				this.store.saveFailure(reasonOf(outcome)),
			);
			await this.store.save(statements);
			return;
		}
		if (givingUp) statements.push(this.outages.onStopped(now));
		app.failing_since ??= now;
		app.last_failure = reasonOf(outcome);
		// It was still recovering, so slow down again.
		if (app.send_limit < FULL_SPEED) app.send_limit = 1;
		await this.store.save([...statements, this.store.saveHealth(app)]);

		if (await this.store.enoughFailuresToPause(app.failing_since)) {
			app.paused_at = now;
			app.next_probe_at = now + timing.probeEvery;
			await this.store.save([this.store.saveHealth(app)]);
		}
	}
}

/** What the app answered, or why it didn't. */
function reasonOf({ httpStatus, error }: Outcome) {
	return httpStatus?.toString() ?? error;
}
