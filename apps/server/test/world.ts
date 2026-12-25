import type { Database } from "bun:sqlite";
import type { Context, Delivery } from "@mint/api/context";
import { appRouter } from "@mint/api/routers/index";
import { asD1, migratedDatabase } from "@mint/db/test/fake-d1";
import { createRouterClient } from "@orpc/server";

import { Requests } from "../../delivery/src/requests";
import type { IntakeEnv } from "../../intake/src/env";
import intake from "../../intake/src/index";
import { forgetSenders } from "../../intake/src/senders";

const INTAKE_URL = "https://intake.test";
export const OWNERS_SECRET = "whsec_owner";

/** The real API, intake and delivery requests around one local database. */
export class World {
	readonly sqlite: Database = migratedDatabase();
	readonly db = asD1(this.sqlite);
	/** Apps that were told to start sending. */
	readonly woken: string[] = [];

	/** Alert channels that got a first message, and how that went. */
	readonly greeted: string[] = [];
	channelError: string | null = null;

	/** Codes sent to new apps, and what those apps answer. */
	readonly codes: { id: string; url: string; secret: string; code: string }[] =
		[];
	codeReply: { status: number | null; error: string | null } = {
		status: 200,
		error: null,
	};

	private delivery = () => {
		const wake = async (ids: string[]) => void this.woken.push(...ids);
		const requests = new Requests(this.db, OWNERS_SECRET, wake, async () => {});
		const tryChannel = async (url: string) => {
			this.greeted.push(url);
			return { error: this.channelError };
		};
		const sendCode = async (app: World["codes"][number]) => {
			this.codes.push(app);
			return this.codeReply;
		};
		const others = { wake, tryChannel, sendCode };
		return Object.assign(requests, others) as unknown as Delivery;
	};

	constructor() {
		// Every Worker starts without anything remembered.
		forgetSenders();
	}

	post(path: string, init: RequestInit) {
		return intake.fetch(
			new Request(`${INTAKE_URL}${path}`, init) as never,
			{
				DB: this.db,
				INTAKE_KEY: "owner-key",
				SETUP_KEY: "setup-key",
				STRIPE_WEBHOOK_SECRET: OWNERS_SECRET,
				DELIVERY: this.delivery(),
			} as unknown as IntakeEnv,
			{ waitUntil() {} } as unknown as ExecutionContext,
		);
	}

	/** One person's browser, with its cookie. */
	browser(network: string | null = null) {
		const context: Context = {
			db: this.db,
			delivery: this.delivery(),
			intake: {
				fetch: (url, init) => this.post(new URL(url).pathname, init),
			},
			intakeUrl: INTAKE_URL,
			testAppUrl: "https://test-app.test",
			webUrl: "https://mint.test",
			key: null,
			setKey: (key) => {
				context.key = key;
			},
			network,
		};
		return {
			context,
			api: createRouterClient(appRouter, { context: () => context }),
		};
	}

	async demo() {
		const browser = this.browser();
		await browser.api.start({});
		const overview = await overviewOf(browser.api);
		const [app] = overview.apps;
		if (!app || !overview.stripe.address) throw new Error("No demo");
		const path = new URL(overview.stripe.address).pathname;
		return { ...browser, overview, app, path };
	}

	rows<T = Record<string, unknown>>(sql: string, ...values: string[]) {
		return this.sqlite.query(sql).all(...values) as T[];
	}

	/** Every row of every table, to see that nothing at all changed. */
	everything() {
		return Object.fromEntries(
			this.rows<{ name: string }>(
				"SELECT name FROM sqlite_master WHERE type = 'table'",
			).map(({ name }) => [name, this.rows(`SELECT * FROM "${name}"`)]),
		);
	}
}

type Api = ReturnType<World["browser"]>["api"];

/** For a browser that must have a sandbox. */
export async function overviewOf(api: Api) {
	const overview = await api.overview({});
	if (!overview) throw new Error("This browser has no sandbox");
	return overview;
}
