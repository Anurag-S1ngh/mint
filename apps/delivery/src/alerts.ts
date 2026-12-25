import { type Channel, post } from "./channel";
import type { Fetcher } from "./send";
import { nextRetryAt, TIMING } from "./timing";

type Claimed = {
	id: string;
	text: string;
	attempts: number;
	created_at: number;
};

const UNSENT = "app_id = ?1 AND sent_at IS NULL AND skipped_at IS NULL";

/**
 * Sends one app's saved alerts. After a crash an alert can arrive twice, which
 * is better than never.
 */
export class Alerts {
	constructor(
		private db: D1Database,
		private appId: string,
		private channelFor: (appId: string) => Promise<Channel | null>,
		private fetcher: Fetcher = (url, init) => fetch(url, init),
		private clock: () => number = Date.now,
	) {}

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
					`UPDATE alerts SET attempts = attempts + 1, next_try_at = ?3
					WHERE ${UNSENT} AND next_try_at <= ?2
					RETURNING id, text, attempts, created_at`,
				)
				.bind(this.appId, now, now + TIMING.claimFor),
			this.db
				.prepare(
					`SELECT min(next_try_at) AS next_try_at FROM alerts WHERE ${UNSENT}`,
				)
				.bind(this.appId),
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
		const channel = await this.channelFor(this.appId);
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

	/** "It's failing" is wrong once it's back. The recovery message covers it. */
	private skipOutdated(now: number) {
		return this.db
			.prepare(
				`UPDATE alerts SET skipped_at = ?2,
					last_error = coalesce(last_error || '. ', '') || 'Outdated before it was sent'
				WHERE ${UNSENT} AND next_try_at <= ?2 AND (
					created_at <= ?3
					OR (kind IN ('failing', 'still_failing', 'retries_stopped') AND EXISTS (
						SELECT 1 FROM outages WHERE id = outage_id
							AND kind = 'app_down' AND recovered_at IS NOT NULL))
					OR (kind = 'failing' AND EXISTS (
						SELECT 1 FROM alerts later WHERE later.outage_id = alerts.outage_id
							AND later.kind = 'still_failing')))`,
			)
			.bind(this.appId, now, now - TIMING.giveUpAfter);
	}

	private finish(
		alert: Claimed,
		column: "sent_at" | "skipped_at",
		error: string | null,
	) {
		return this.db
			.prepare(`UPDATE alerts SET ${column} = ?, last_error = ? WHERE id = ?`)
			.bind(this.clock(), error, alert.id)
			.run();
	}

	private tryLater(alert: Claimed, error: string, wait: number) {
		const now = this.clock();
		const next = nextRetryAt(alert.attempts, alert.created_at, now);
		return this.db
			.prepare("UPDATE alerts SET next_try_at = ?, last_error = ? WHERE id = ?")
			.bind(Math.max(next, now + wait), error, alert.id)
			.run();
	}
}
