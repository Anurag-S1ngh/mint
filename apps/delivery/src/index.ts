import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";

import { Sender } from "./sender";
import { Store } from "./store";
import { sweep } from "./sweep";

type DeliveryEnv = {
	DB: D1Database;
	APP_SENDER: DurableObjectNamespace<AppSender>;
};

const RETRY_RUN_AFTER = 30_000;

/**
 * One per receiving app, so a slow app only holds up itself. It keeps nothing
 * but its app's ID and an alarm: everything else is in the database.
 */
export class AppSender extends DurableObject<DeliveryEnv> {
	private sender: Sender | undefined;

	async wake(appId: string) {
		if ((await this.ctx.storage.get("appId")) !== appId) {
			await this.ctx.storage.put("appId", appId);
		}
		this.sender?.nudge();
		await this.runAt(Date.now());
	}

	override async alarm() {
		const appId = await this.ctx.storage.get<string>("appId");
		if (!appId) return;
		this.sender ??= new Sender(new Store(this.env.DB, appId));
		try {
			const next = await this.sender.run();
			if (next !== null) await this.runAt(next);
		} catch (error) {
			// Cloudflare stops retrying a failed alarm after a few tries. We don't.
			console.error("Delivery run failed", error);
			await this.runAt(Date.now() + RETRY_RUN_AFTER);
		}
	}

	/** There is only one alarm, so never push an earlier one back. */
	private async runAt(time: number) {
		const current = await this.ctx.storage.getAlarm();
		if (current === null || time < current) {
			await this.ctx.storage.setAlarm(time);
		}
	}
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
