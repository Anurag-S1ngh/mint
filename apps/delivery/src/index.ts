import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";

import type { Choice } from "@mint/senders/replay";

import { Alerts, appAlerts, senderAlerts } from "./alerts";
import { runBatch, runHeldBatch } from "./batch";
import { findChannel, tryChannel } from "./channel";
import { type NewApp, sendCode } from "./code";
import { HeldEvents, sendersToCheck } from "./held";
import { Outages } from "./outages";
import { Requests } from "./requests";
import { Runner } from "./runner";
import { Sender } from "./sender";
import { Store } from "./store";
import { sweep } from "./sweep";
import { cleanUp, resetSwitches } from "./unused";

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
			alerts: new Alerts(DB, appAlerts(appId), () =>
				findChannel(DB, { app: appId }, this.env.ALERT_WEBHOOK_URL),
			),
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
				findChannel(this.env.DB, { source }, this.env.ALERT_WEBHOOK_URL),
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

function wakeAll(env: DeliveryEnv, appIds: string[]) {
	return Promise.all(
		appIds.map((appId) => env.APP_SENDER.getByName(appId).wake(appId)),
	);
}

/** What other Workers can ask for. They say for which sandbox. */
export class Senders extends WorkerEntrypoint<DeliveryEnv> {
	private get requests() {
		return new Requests(
			this.env.DB,
			this.env.STRIPE_WEBHOOK_SECRET,
			(appIds) => wakeAll(this.env, appIds),
			(source) => checkHeld(this.env, source),
		);
	}

	/** Only makes sending start sooner, so it needs no sandbox. */
	async wake(appIds: string[]) {
		await wakeAll(this.env, appIds);
	}

	/** Posts one message there. Returns what went wrong, or null. */
	async tryChannel(url: string) {
		return tryChannel(url);
	}

	/** Sends a new app its code. Returns what it answered, or what went wrong. */
	async sendCode(app: NewApp) {
		return sendCode(app);
	}

	async setSecret(sandboxId: string, secret: string) {
		return this.requests.setSecret(sandboxId, secret);
	}

	async listHeld(sandboxId: string) {
		return this.requests.listHeld(sandboxId);
	}

	async clearHeld(sandboxId: string, ids: string[]) {
		return this.requests.clearHeld(sandboxId, ids);
	}

	async previewReplay(sandboxId: string, choice: Choice) {
		return this.requests.previewReplay(sandboxId, choice);
	}

	async startReplay(
		sandboxId: string,
		id: string,
		choice: Choice,
		expected: number,
	) {
		return this.requests.startReplay(sandboxId, id, choice, expected);
	}

	async stopReplay(sandboxId: string, id: string) {
		return this.requests.stopReplay(sandboxId, id);
	}

	async replayProgress(sandboxId: string, id: string) {
		return this.requests.replayProgress(sandboxId, id);
	}

	async listOutages(sandboxId: string) {
		return this.requests.listOutages(sandboxId);
	}
}

export default {
	async scheduled({ scheduledTime }, env) {
		const hourly = new Date(scheduledTime).getUTCMinutes() === 7;
		// All of them always run: trouble with one must not stop deliveries.
		const results = await Promise.allSettled([
			sweep(env.DB, Date.now()).then((appIds) => wakeAll(env, appIds)),
			sendersToCheck(env.DB).then((sources) =>
				Promise.all(sources.map((source) => checkHeld(env, source))),
			),
			resetSwitches(env.DB, Date.now()),
			hourly && cleanUp(env.DB, Date.now()),
		]);
		for (const result of results) {
			if (result.status === "rejected") {
				console.error("One-minute check failed", result.reason);
			}
		}
	},
} satisfies ExportedHandler<DeliveryEnv>;
