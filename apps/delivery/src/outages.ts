import { timingFor } from "@mint/senders/timing";

import {
	type AlertKind,
	failingText,
	recoveredText,
	retriesStoppedText,
	stuckText,
} from "./alert-text";
import { type App, IS_SPED_UP } from "./store";

type Outage = {
	id: string;
	kind: "app_down" | "stuck_events";
	started_at: number;
	recovered_at: number | null;
	/** Kinds of alert it already has, separated by commas. */
	alerts: string | null;
};
type NamedApp = App & { name: string };

/**
 * `d` is an event some outage of the same app already held up, and not one that
 * ended before the event was replayed.
 */
const HELD_UP_BEFORE = `EXISTS (
	SELECT 1 FROM outages o JOIN outage_events e ON e.outage_id = o.id
	WHERE o.app_id = d.app_id AND e.event_id = d.event_id
		AND coalesce(o.settled_at, d.created_at) >= d.created_at)`;

/**
 * A failure that says something about the app. An event that kept failing while
 * others got through only says something about itself.
 */
const FRESH_FAILURE = `EXISTS (
	SELECT 1 FROM deliveries d
	WHERE d.app_id = ?1 AND d.status = 'waiting' AND d.last_failed_at >= ?2
		AND d.retried_early = 0 AND NOT ${HELD_UP_BEFORE})`;

/** Opens, closes and reports one app's outages. */
export class Outages {
	constructor(
		private db: D1Database,
		private appId: string,
	) {}

	/**
	 * Statements for the first success after a failure. They go in the same
	 * transaction, before the delivery is marked delivered, so everything that
	 * was still waiting is saved with the outage.
	 */
	onRecovery(app: App, now: number) {
		return [
			// It may have been down long enough without a check in between.
			...this.open(app, now),
			this.link("d.status = 'waiting'"),
			this.db
				.prepare(
					`UPDATE outages SET recovered_at = ?
					WHERE app_id = ? AND kind = 'app_down'
						AND recovered_at IS NULL AND settled_at IS NULL`,
				)
				.bind(now, this.appId),
		];
	}

	/**
	 * Saves events with their outage as their retries stop. Waiting for the
	 * recovery would leave them out of an outage that never ends.
	 */
	onStopped(now: number) {
		return this.db
			.prepare(
				`INSERT INTO outage_events (outage_id, event_id)
				SELECT o.id, d.event_id FROM deliveries d
				JOIN outages o ON o.id = (
					SELECT id FROM outages WHERE app_id = ?1 AND settled_at IS NULL
					ORDER BY kind = 'app_down' DESC LIMIT 1)
				WHERE d.app_id = ?1 AND d.status = 'needs_you' AND d.stopped_at = ?2
				ON CONFLICT DO NOTHING`,
			)
			.bind(this.appId, now);
	}

	/**
	 * Opens and settles outages and writes the alerts that are due. Returns when
	 * to look again, or null.
	 */
	async check(now: number) {
		const app = await this.db
			.prepare(
				`SELECT *, ${IS_SPED_UP} FROM apps WHERE id = ? AND removed_at IS NULL`,
			)
			.bind(this.appId)
			.first<NamedApp>();
		if (!app) return null;
		const timing = timingFor(app.sped_up);

		let outages = await this.unsettled();
		let down = outages.find((outage) => outage.kind === "app_down");
		if (!down || down.recovered_at !== null) {
			const opening = this.open(app, now);
			if (opening.length > 0) {
				await this.db.batch(opening);
				outages = await this.unsettled();
				down = outages.find((outage) => outage.kind === "app_down");
			}
		}

		const lookAgain: (number | null)[] = [];
		if (app.failing_since !== null) {
			lookAgain.push(app.failing_since + timing.outageAfter);
		}
		if (down && down.recovered_at === null) {
			await this.alertWhileDown(app, down, now);
			lookAgain.push(
				down.started_at + timing.alertAfter,
				down.started_at + timing.remindAfter,
			);
		} else if (down?.recovered_at) {
			await this.settle(app, down, down.recovered_at, now);
			lookAgain.push(down.recovered_at + timing.settleWithin);
		} else if (app.paused_at === null) {
			const stuck = outages.find((outage) => outage.kind === "stuck_events");
			lookAgain.push(await this.checkStuck(app, stuck, now));
		}
		const times = lookAgain.filter((time) => time !== null && time > now);
		return times.length > 0 ? Math.min(...(times as number[])) : null;
	}

	/** Nothing yet if the app has only been failing for a moment. */
	private open(app: App, now: number) {
		const since = app.failing_since;
		const timing = timingFor(app.sped_up);
		if (since === null) return [];
		if (app.paused_at === null && now < since + timing.outageAfter) return [];
		const isDown = app.paused_at === null ? FRESH_FAILURE : "?2 = ?2";
		return [
			this.db
				.prepare(
					`UPDATE outages SET recovered_at = NULL
					WHERE app_id = ?1 AND kind = 'app_down' AND settled_at IS NULL
						AND recovered_at IS NOT NULL AND ${isDown}`,
				)
				.bind(this.appId, since),
			this.db
				.prepare(
					`INSERT INTO outages (id, app_id, kind, started_at, sped_up)
					SELECT ?3, ?1, 'app_down', ?2, ?4 WHERE ${isDown} AND EXISTS
						(SELECT 1 FROM apps WHERE id = ?1 AND removed_at IS NULL)
					ON CONFLICT DO NOTHING`,
				)
				.bind(this.appId, since, crypto.randomUUID(), app.sped_up),
			// Retries may already have stopped for some of its events.
			this.link("d.status = 'needs_you' AND d.stopped_at >= o.started_at"),
		];
	}

	/** Saves events with the outage that is going on, if there is one. */
	private link(which: string) {
		return this.db
			.prepare(
				`INSERT INTO outage_events (outage_id, event_id)
				SELECT o.id, d.event_id
				FROM outages o JOIN deliveries d ON d.app_id = o.app_id AND ${which}
				WHERE o.app_id = ? AND o.kind = 'app_down'
					AND o.recovered_at IS NULL AND o.settled_at IS NULL
				ON CONFLICT DO NOTHING`,
			)
			.bind(this.appId);
	}

	private async unsettled() {
		const { results } = await this.db
			.prepare(
				`SELECT *, (SELECT group_concat(kind) FROM alerts
					WHERE outage_id = outages.id) AS alerts
				FROM outages WHERE app_id = ? AND settled_at IS NULL`,
			)
			.bind(this.appId)
			.all<Outage>();
		return results;
	}

	private async alertWhileDown(app: NamedApp, outage: Outage, now: number) {
		const timing = timingFor(app.sped_up);
		const downFor = now - outage.started_at;
		// Only the latest one, if we were late enough to miss the first.
		const due =
			downFor >= timing.remindAfter
				? "still_failing"
				: downFor >= timing.alertAfter
					? "failing"
					: null;
		if (due && !hasAlert(outage, due)) {
			const waiting = await this.db
				.prepare(
					`SELECT count(*) AS count, min(created_at) AS oldest FROM deliveries
					WHERE app_id = ? AND status = 'waiting'`,
				)
				.bind(this.appId)
				.first<{ count: number; oldest: number | null }>();
			const text = failingText({
				app: app.name,
				reminder: due === "still_failing",
				downFor,
				waiting: waiting?.count ?? 0,
				lastReply: await this.lastReply(),
				stopsIn:
					waiting?.oldest == null
						? null
						: waiting.oldest + timing.giveUpAfter - now,
			});
			await this.db.batch([this.alert(app, outage, due, text, now)]);
		}
		await this.alertIfStopped(app, outage, now);
	}

	private async alertIfStopped(app: NamedApp, outage: Outage, now: number) {
		if (hasAlert(outage, "retries_stopped")) return;
		const { stopped } = await this.progress(outage);
		if (stopped === 0) return;
		const text = retriesStoppedText({
			app: app.name,
			stopped,
			giveUpAfter: timingFor(app.sped_up).giveUpAfter,
			downFor: outage.kind === "app_down" ? now - outage.started_at : null,
		});
		await this.db.batch([
			this.alert(app, outage, "retries_stopped", text, now),
		]);
	}

	/** Finishes an outage once its events are delivered, or after a few minutes. */
	private async settle(
		app: NamedApp,
		outage: Outage,
		recoveredAt: number,
		now: number,
	) {
		if (app.failing_since !== null) {
			// It may be going down again. Within a minute we will know.
			const row = await this.db
				.prepare(`SELECT ${FRESH_FAILURE} AS failing`)
				.bind(this.appId, app.failing_since)
				.first<{ failing: number }>();
			if (row?.failing) return;
		}
		const { settleWithin, giveUpAfter } = timingFor(app.sped_up);
		const progress = await this.progress(outage);
		if (progress.waiting > 0 && now < recoveredAt + settleWithin) return;

		const statements = [this.markSettled(outage, now)];
		// A short outage that nobody heard about needs no good news either.
		if (outage.alerts) {
			const text = recoveredText({
				app: app.name,
				downFor: recoveredAt - outage.started_at,
				giveUpAfter,
				...progress,
			});
			statements.push(this.alert(app, outage, "recovered", text, now));
		}
		await this.db.batch(statements);
	}

	/** Events that keep failing while the app takes others. */
	private async checkStuck(
		app: NamedApp,
		outage: Outage | undefined,
		now: number,
	) {
		const stuck = `d.app_id = ?1 AND d.status = 'waiting'
			AND (d.retried_early = 1 OR ${HELD_UP_BEFORE})
			AND d.last_failed_at > coalesce((
				SELECT max(recovered_at) FROM outages
				WHERE app_id = ?1 AND kind = 'app_down'), 0)`;
		const { stuckAfter, giveUpAfter } = timingFor(app.sped_up);
		const longEnough = now - stuckAfter;
		const found = await this.db
			.prepare(
				`SELECT coalesce(sum(d.created_at <= ?2), 0) AS count,
					min(d.created_at) AS oldest,
					min(CASE WHEN d.created_at > ?2 THEN d.created_at END) AS next
				FROM deliveries d WHERE ${stuck}`,
			)
			.bind(this.appId, longEnough)
			.first<{ count: number; oldest: number; next: number | null }>();
		const count = found?.count ?? 0;

		if (count > 0) {
			const id = outage?.id ?? crypto.randomUUID();
			const statements = [
				this.db
					.prepare(
						`INSERT INTO outage_events (outage_id, event_id)
						SELECT ?3, d.event_id FROM deliveries d
						WHERE ${stuck} AND d.created_at <= ?2
						ON CONFLICT DO NOTHING`,
					)
					.bind(this.appId, longEnough, id),
			];
			if (!outage) {
				statements.unshift(
					this.db
						.prepare(
							`INSERT INTO outages (id, app_id, kind, started_at, sped_up)
							VALUES (?, ?, 'stuck_events', ?, ?)`,
						)
						.bind(id, this.appId, found?.oldest ?? now, app.sped_up),
				);
				const text = stuckText({
					app: app.name,
					stuck: count,
					giveUpAfter,
					lastReply: await this.lastReply(),
				});
				statements.push(this.alert(app, { id }, "stuck_events", text, now));
			}
			await this.db.batch(statements);
		}
		if (outage) {
			await this.alertIfStopped(app, outage, now);
			if (count === 0) await this.db.batch([this.markSettled(outage, now)]);
		}
		return found?.next == null ? null : found.next + stuckAfter;
	}

	/** Where the events saved with an outage are now. */
	private async progress(outage: Outage) {
		const row = await this.db
			.prepare(
				`SELECT coalesce(sum(d.status = 'delivered'), 0) AS delivered,
					coalesce(sum(d.status = 'waiting'), 0) AS waiting,
					coalesce(sum(d.status = 'needs_you'), 0) AS stopped
				FROM outage_events e
				JOIN deliveries d ON d.event_id = e.event_id AND d.app_id = ?
				WHERE e.outage_id = ?`,
			)
			.bind(this.appId, outage.id)
			.first<{ delivered: number; waiting: number; stopped: number }>();
		return row ?? { delivered: 0, waiting: 0, stopped: 0 };
	}

	private async lastReply() {
		const row = await this.db
			.prepare(
				`SELECT a.http_status, a.error FROM deliveries d
				JOIN attempts a ON a.event_id = d.event_id AND a.app_id = d.app_id
				WHERE d.app_id = ? AND d.status = 'waiting' AND d.last_failed_at IS NOT NULL
					AND a.finished_at IS NOT NULL
				ORDER BY a.finished_at DESC LIMIT 1`,
			)
			.bind(this.appId)
			.first<{ http_status: number | null; error: string | null }>();
		return row?.http_status?.toString() ?? row?.error ?? null;
	}

	private markSettled(outage: Outage, now: number) {
		return this.db
			.prepare("UPDATE outages SET settled_at = ? WHERE id = ?")
			.bind(now, outage.id);
	}

	/** Saved here and sent later, so a crash can't lose it. */
	private alert(
		app: App,
		outage: { id: string },
		kind: AlertKind,
		text: string,
		now: number,
	) {
		return this.db
			.prepare(
				`INSERT INTO alerts (id, outage_id, app_id, kind, text, created_at, next_try_at)
				VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6) ON CONFLICT DO NOTHING`,
			)
			.bind(
				crypto.randomUUID(),
				outage.id,
				this.appId,
				kind,
				app.sped_up ? `[Sped-up test] ${text}` : text,
				now,
			);
	}
}

function hasAlert(outage: Outage, kind: AlertKind) {
	return outage.alerts?.split(",").includes(kind) ?? false;
}
