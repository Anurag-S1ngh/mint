import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";

import { Alerts, appAlerts, senderAlerts } from "./alerts";
import { runBatch, runHeldBatch } from "./batch";
import { type Channel, parseChannel } from "./channel";
import { HeldEvents, sendersToCheck } from "./held";
import { Outages } from "./outages";
import { type Choice, problemWith, Replays } from "./replay";
import { Runner } from "./runner";
import { Sender } from "./sender";
import { Store } from "./store";
import { sweep } from "./sweep";

type DeliveryEnv = {
	DB: D1Database;
	APP_SENDER: DurableObjectNamespace<AppSender>;
	HELD_CHECKER: DurableObjectNamespace<HeldChecker>;
	ALERT_WEBHOOK_URL: string;
	/** Used until the secret is changed for the first time. */
	STRIPE_WEBHOOK_SECRET: string;
};

/**
 * One per receiving app, so a slow app only holds up itself. It keeps nothing
 * but its app's ID and an alarm: everything else is in the database.
 */
export class AppSender extends DurableObject<DeliveryEnv> {
	private sender: Sender | undefined;
	private runner = new Runner(
		// Calling ourselves gives each batch its own limit on outgoing requests.
		() => this.env.APP_SENDER.get(this.ctx.id).sendBatch(),
		this.ctx.storage,
	);

	async wake(appId: string) {
		if ((await this.ctx.storage.get("appId")) !== appId) {
			await this.ctx.storage.put("appId", appId);
		}
		this.startSending();
	}

	override async alarm() {
		this.startSending();
	}

	/** Not awaited, so whoever woke us doesn't wait for the receiving app. */
	private startSending() {
		this.sender?.nudge();
		this.ctx.waitUntil(this.runner.start());
	}

	/** Only the runner calls this, or two runs could overlap. */
	async sendBatch() {
		const appId = await this.ctx.storage.get<string>("appId");
		if (!appId) return null;
		const { DB } = this.env;
		const outages = new Outages(DB, appId);
		this.sender ??= new Sender(new Store(DB, appId), outages);
		return runBatch({
			sender: this.sender,
			outages,
			alerts: new Alerts(DB, appAlerts(appId), () => alertChannel(this.env)),
			inBackground: (work) => this.ctx.waitUntil(work),
		});
	}
}

/** One per sender. Checks its held events again after the secret changes. */
export class HeldChecker extends DurableObject<DeliveryEnv> {
	private runner = new Runner(
		// Calling ourselves gives each batch its own limits.
		() => this.env.HELD_CHECKER.get(this.ctx.id).checkBatch(),
		this.ctx.storage,
	);

	async wake(source: string) {
		if ((await this.ctx.storage.get("source")) !== source) {
			await this.ctx.storage.put("source", source);
		}
		this.ctx.waitUntil(this.runner.start());
	}

	override async alarm() {
		this.ctx.waitUntil(this.runner.start());
	}

	/** Only the runner calls this, or two runs could overlap. */
	async checkBatch() {
		const source = await this.ctx.storage.get<string>("source");
		if (!source) return null;
		return runHeldBatch({
			held: heldEvents(this.env, source),
			alerts: new Alerts(this.env.DB, senderAlerts(source), () =>
				alertChannel(this.env),
			),
			wakeApps: async (appIds) => {
				await wakeAll(this.env, appIds);
			},
			inBackground: (work) => this.ctx.waitUntil(work),
		});
	}
}

function heldEvents(env: DeliveryEnv, source: string) {
	return new HeldEvents(env.DB, source, env.STRIPE_WEBHOOK_SECRET);
}

function checkHeld(env: DeliveryEnv, source: string) {
	return env.HELD_CHECKER.getByName(source).wake(source);
}

/**
 * The only place that decides where an app's alerts go. For one channel per
 * sandbox, look it up by app here instead.
 */
async function alertChannel(env: DeliveryEnv): Promise<Channel | null> {
	return parseChannel(env.ALERT_WEBHOOK_URL);
}

function wakeAll(env: DeliveryEnv, appIds: string[]) {
	return Promise.all(
		appIds.map((appId) => env.APP_SENDER.getByName(appId).wake(appId)),
	);
}

/** What other Workers can ask for. */
export class Senders extends WorkerEntrypoint<DeliveryEnv> {
	/** Intake calls this after it saves an event. */
	async wake(appIds: string[]) {
		await wakeAll(this.env, appIds);
	}

	/** Also checks the sender's held events again. */
	async setSecret(source: string, secret: string) {
		await heldEvents(this.env, source).setSecret(secret, Date.now());
		try {
			await checkHeld(this.env, source);
		} catch (error) {
			// The secret is saved, and the one-minute check starts the recheck.
			console.error("Could not start the recheck", error);
		}
	}

	async listHeld(source: string) {
		return heldEvents(this.env, source).list();
	}

	async clearHeld(source: string, ids: string[]) {
		return heldEvents(this.env, source).clear(ids, Date.now());
	}

	async previewReplay(choice: Choice) {
		const error = problemWith(choice);
		if (error) return { error };
		return new Replays(this.env.DB).preview(choice);
	}

	/** `expected` is the preview's total. Asking twice with one ID starts it once. */
	async startReplay(id: string, choice: Choice, expected: number) {
		const error = problemWith(choice);
		if (error) return { error };
		const replays = new Replays(this.env.DB);
		if (!(await replays.start(id, choice, expected, Date.now()))) {
			return { error: "This changed since the preview. Look at it again." };
		}
		try {
			await wakeAll(this.env, choice.apps);
		} catch (error) {
			// It is saved, and the one-minute check starts it.
			console.error("Could not start the replay", error);
		}
		return replays.progress(id);
	}

	async stopReplay(id: string) {
		const replays = new Replays(this.env.DB);
		await replays.stop(id, Date.now());
		return replays.progress(id);
	}

	async replayProgress(id: string) {
		return new Replays(this.env.DB).progress(id);
	}

	async listOutages() {
		return new Replays(this.env.DB).outages();
	}
}

export default {
	async scheduled(_controller, env) {
		// Both always run: trouble with held events must not stop deliveries.
		const results = await Promise.allSettled([
			sweep(env.DB, Date.now()).then((appIds) => wakeAll(env, appIds)),
			sendersToCheck(env.DB).then((sources) =>
				Promise.all(sources.map((source) => checkHeld(env, source))),
			),
		]);
		for (const result of results) {
			if (result.status === "rejected") {
				console.error("One-minute check failed", result.reason);
			}
		}
	},
} satisfies ExportedHandler<DeliveryEnv>;
