import { NORMAL } from "@mint/senders/timing";

import { type Channel, post } from "./channel";
import type { Fetcher } from "./send";
import { nextRetryAt } from "./timing";

type Claimed = {
	id: string;
	text: string;
	attempts: number;
	created_at: number;
};

type Queue = {
	table: "alerts" | "sender_alerts";
	/** The app or sender the alerts are about. */
	owner: "app_id" | "source";
	id: string;
	/** SQL for an alert that is no longer true. */
	outdated: string;
};

/** "It's failing" is wrong once it's back. The recovery message covers it. */
export const appAlerts = (appId: string): Queue => ({
	table: "alerts",
	owner: "app_id",
	id: appId,
	outdated: `(kind IN ('failing', 'still_failing', 'retries_stopped') AND EXISTS (
			SELECT 1 FROM outages WHERE id = outage_id
				AND kind = 'app_down' AND recovered_at IS NOT NULL))
		OR (kind = 'failing' AND EXISTS (
			SELECT 1 FROM alerts later WHERE later.outage_id = alerts.outage_id
				AND later.kind = 'still_failing'))`,
});

/** The secret was changed or the held events were cleared since. */
export const senderAlerts = (source: string): Queue => ({
	table: "sender_alerts",
	owner: "source",
	id: source,
	outdated: `since < (SELECT alert_from FROM senders
		WHERE senders.source = sender_alerts.source)`,
});

/**
 * Sends one app's or sender's saved alerts. After a crash an alert can arrive twice, which
 * is better than never. Slack and Discord are real services, so these waits
 * stay the same when time is sped up.
 */
export class Alerts {
	constructor(
		private db: D1Database,
		private queue: Queue,
		private findChannel: () => Promise<Channel | null>,
		private fetcher: Fetcher = (url, init) => fetch(url, init),
		private clock: () => number = Date.now,
	) {}

	private get unsent() {
		return `${this.queue.owner} = ?1 AND sent_at IS NULL AND skipped_at IS NULL`;
	}

	/**
	 * Takes the alerts that are due. Until they are sent, `next` is when to try
	 * again. It is always later than now.
	 */
	async claimDue() {
		const now = this.clock();
		const [, claimed, next] = await this.db.batch<
			Claimed & { next_try_at: number | null }
		>([
			this.skipOutdated(now),
			this.db
				.prepare(
					`UPDATE ${this.queue.table} SET attempts = attempts + 1, next_try_at = ?3
					WHERE ${this.unsent} AND next_try_at <= ?2
					RETURNING id, text, attempts, created_at`,
				)
				.bind(this.queue.id, now, now + NORMAL.claimFor),
			this.db
				.prepare(
					`SELECT min(next_try_at) AS next_try_at FROM ${this.queue.table} WHERE ${this.unsent}`,
				)
				.bind(this.queue.id),
		]);
		return {
			alerts: (claimed?.results ?? []).sort(
				(a, b) => a.created_at - b.created_at,
			),
			next: next?.results[0]?.next_try_at ?? null,
		};
	}

	async send(alerts: Claimed[]) {
		if (alerts.length === 0) return;
		const channel = await this.findChannel();
		for (const alert of alerts) {
			if (!channel) {
				await this.finish(alert, "skipped_at", "No alert channel is set");
				continue;
			}
			const posted = await post(channel, alert.text, this.fetcher);
			if (posted.ok) await this.finish(alert, "sent_at", null);
			else await this.tryLater(alert, posted.error, posted.wait);
		}
	}

	private skipOutdated(now: number) {
		return this.db
			.prepare(
				`UPDATE ${this.queue.table} SET skipped_at = ?2,
					last_error = coalesce(last_error || '. ', '') || 'Outdated before it was sent'
				WHERE ${this.unsent} AND next_try_at <= ?2 AND (
					created_at <= ?3 OR ${this.queue.outdated})`,
			)
			.bind(this.queue.id, now, now - NORMAL.giveUpAfter);
	}

	private finish(
		alert: Claimed,
		column: "sent_at" | "skipped_at",
		error: string | null,
	) {
		return this.db
			.prepare(
				`UPDATE ${this.queue.table} SET ${column} = ?, last_error = ? WHERE id = ?`,
			)
			.bind(this.clock(), error, alert.id)
			.run();
	}

	private tryLater(alert: Claimed, error: string, wait: number) {
		const now = this.clock();
		const next = nextRetryAt(NORMAL, alert.attempts, alert.created_at, now);
		return this.db
			.prepare(
				`UPDATE ${this.queue.table} SET next_try_at = ?, last_error = ? WHERE id = ?`,
			)
			.bind(Math.max(next, now + wait), error, alert.id)
			.run();
	}
}
