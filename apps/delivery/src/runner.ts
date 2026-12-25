/** How soon the backup alarm restarts a run that crashed. */
export const BACKUP_AFTER = 30_000;

export type Alarm = {
	getAlarm(): Promise<number | null>;
	setAlarm(time: number): Promise<void>;
	deleteAlarm(): Promise<void>;
};

/**
 * Keeps one app's deliveries going, or one sender's rechecks, one run at a time. A new event, the alarm
 * and the one-minute check all come through `start`. Cloudflare can fire an
 * alarm many seconds late, so nothing that is due now ever waits for one.
 */
export class Runner {
	private running = false;
	private startAgain = false;

	constructor(
		/** Sends one batch and returns when to send again, or null. */
		private sendBatch: () => Promise<number | null>,
		private alarm: Alarm,
		private clock: () => number = Date.now,
	) {}

	async start() {
		// Nothing is awaited between the check and the change, so two callers
		// can't both get through.
		if (this.running) {
			this.startAgain = true;
			return;
		}
		this.running = true;
		let batches = 0;
		try {
			let next: number | null;
			do {
				this.startAgain = false;
				// Before sending, so a crash always leaves something to restart us.
				await this.setBackup();
				next = await this.sendBatch();
				batches++;
				if (next === null) await this.alarm.deleteAlarm();
				else if (next > this.clock()) await this.alarm.setAlarm(next);
			} while (this.startAgain || (next !== null && next <= this.clock()));
		} catch (error) {
			console.error("Run failed", error);
			// Go straight on if this run was getting somewhere, otherwise wait.
			const wait = batches > 0 ? 0 : BACKUP_AFTER;
			await this.alarm.setAlarm(this.clock() + wait);
		} finally {
			this.running = false;
		}
	}

	/** Keeps an alarm that is already soon enough. Replaces one that is overdue. */
	private async setBackup() {
		const now = this.clock();
		const current = await this.alarm.getAlarm();
		if (current === null || current < now || current > now + BACKUP_AFTER) {
			await this.alarm.setAlarm(now + BACKUP_AFTER);
		}
	}
}
