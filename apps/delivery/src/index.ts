import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";

import { Alerts } from "./alerts";
import { runBatch } from "./batch";
import { type Channel, parseChannel } from "./channel";
import { Outages } from "./outages";
import { Runner } from "./runner";
import { Sender } from "./sender";
import { Store } from "./store";
import { sweep } from "./sweep";

type DeliveryEnv = {
	DB: D1Database;
	APP_SENDER: DurableObjectNamespace<AppSender>;
	ALERT_WEBHOOK_URL: string;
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
			alerts: new Alerts(DB, appId, () => alertChannel(this.env)),
			inBackground: (work) => this.ctx.waitUntil(work),
		});
	}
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

/** Intake calls this after it saves an event. */
export class Senders extends WorkerEntrypoint<DeliveryEnv> {
	async wake(appIds: string[]) {
		await wakeAll(this.env, appIds);
	}
}

export default {
	async scheduled(_controller, env) {
		await wakeAll(env, await sweep(env.DB, Date.now()));
	},
} satisfies ExportedHandler<DeliveryEnv>;
