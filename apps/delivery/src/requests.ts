import { OWNER, whyFull } from "@mint/senders/limits";
import type { Choice } from "@mint/senders/replay";

import { HeldEvents } from "./held";
import { problemWith, Replays } from "./replay";

/**
 * What other Workers can ask for on behalf of one sandbox. Anything that isn't
 * in that sandbox is treated as if it didn't exist.
 */
export class Requests {
	constructor(
		private db: D1Database,
		private deployedSecret: string,
		private wakeApps: (appIds: string[]) => Promise<unknown>,
		private checkHeld: (source: string) => Promise<unknown>,
	) {}

	/** Also checks the sandbox's held events again. */
	async setSecret(sandboxId: string, secret: string) {
		const held = await this.held(sandboxId);
		if (!held) return;
		await held.events.setSecret(secret, Date.now());
		// The secret is saved, and the one-minute check starts the recheck.
		await this.orLater(() => this.checkHeld(held.source));
	}

	async listHeld(sandboxId: string) {
		return (await this.held(sandboxId))?.events.list() ?? [];
	}

	async clearHeld(sandboxId: string, ids: string[]) {
		return (await this.held(sandboxId))?.events.clear(ids, Date.now()) ?? 0;
	}

	async previewReplay(sandboxId: string, choice: Choice) {
		const error = problemWith(choice);
		if (error) return { error };
		return this.replays(sandboxId).preview(choice, Date.now());
	}

	/** `expected` is the preview's total. Asking twice with one ID starts it once. */
	async startReplay(
		sandboxId: string,
		id: string,
		choice: Choice,
		expected: number,
	) {
		const error =
			problemWith(choice) ??
			(sandboxId === OWNER ? null : await whyFull(this.db, Date.now()));
		if (error) return { error };
		const replays = this.replays(sandboxId);
		if (!(await replays.start(id, choice, expected, Date.now()))) {
			return { error: "This changed since the preview. Look at it again." };
		}
		const progress = await replays.progress(id);
		// Only the apps that are in it: a choice can name somebody else's.
		const appIds = progress?.apps.map((row) => row.app) ?? [];
		await this.orLater(() => this.wakeApps(appIds));
		return progress;
	}

	async stopReplay(sandboxId: string, id: string) {
		const replays = this.replays(sandboxId);
		await replays.stop(id, Date.now());
		return replays.progress(id);
	}

	async replayProgress(sandboxId: string, id: string) {
		return this.replays(sandboxId).progress(id);
	}

	async listOutages(sandboxId: string) {
		return this.replays(sandboxId).outages();
	}

	private replays(sandboxId: string) {
		return new Replays(this.db, sandboxId);
	}

	private async held(sandboxId: string) {
		const row = await this.db
			.prepare(
				"SELECT source FROM senders WHERE sandbox_id = ? AND kind = 'stripe'",
			)
			.bind(sandboxId)
			.first<{ source: string }>();
		if (!row) return null;
		const { source } = row;
		return {
			source,
			events: new HeldEvents(this.db, source, this.deployedSecret),
		};
	}

	/** For work that is saved already: the one-minute check starts it too. */
	private async orLater(start: () => Promise<unknown>) {
		try {
			await start();
		} catch (error) {
			console.error("Could not start right away", error);
		}
	}
}
