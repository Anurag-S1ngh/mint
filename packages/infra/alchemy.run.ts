import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import "varlock/auto-load";

export const db = Cloudflare.D1.Database("database", {
	name: "mint-db",
	migrations: "../../packages/db/src/migrations",
});

export const server = Cloudflare.Worker("server", {
	main: "../../apps/server/src/index.ts",
	compatibility: {
		flags: ["nodejs_compat"],
	},
	env: {
		DB: db,
		CORS_ORIGIN: Config.String("CORS_ORIGIN"),
	},
	dev: {
		port: 3000,
	},
});

export const testApp = Cloudflare.Worker("test-app", {
	name: "mint-test-app",
	main: "../../apps/test-app/src/index.ts",
	dev: {
		port: 3003,
	},
});

export const delivery = Cloudflare.Worker("delivery", {
	name: "mint-delivery",
	main: "../../apps/delivery/src/index.ts",
	// Only intake and the schedule call it, so it has no public address.
	workersDev: false,
	compatibility: {
		// Lets us reach the test app at its public address on the same account.
		flags: ["global_fetch_strictly_public"],
	},
	env: {
		DB: db,
		APP_SENDER: Cloudflare.DurableObject("AppSender"),
		HELD_CHECKER: Cloudflare.DurableObject("HeldChecker"),
		STRIPE_WEBHOOK_SECRET: Config.Redacted("STRIPE_WEBHOOK_SECRET"),
		ALERT_WEBHOOK_URL: Config.Redacted("ALERT_WEBHOOK_URL"),
	},
	crons: ["* * * * *"],
	dev: {
		port: 3004,
	},
});

export type ServerEnv = Cloudflare.InferEnv<typeof server>;

export default Alchemy.Stack(
	"mint",
	{
		providers: Cloudflare.providers(),
		// Cloudflare.state() would deploy a shared "alchemy-state-store" Worker to the
		// account, even from `bun run dev`. Keep state in .alchemy/ instead.
		state: Alchemy.localState(),
	},
	Effect.gen(function* () {
		const testAppWorker = yield* testApp;
		const deliveryWorker = yield* delivery;
		const intakeWorker = yield* Cloudflare.Worker("intake", {
			name: "mint-intake",
			main: "../../apps/intake/src/index.ts",
			compatibility: {
				// Lets us reach the test app at its public address on the same account.
				flags: ["global_fetch_strictly_public"],
			},
			env: {
				DB: db,
				INTAKE_KEY: Config.Redacted("INTAKE_KEY"),
				SETUP_KEY: Config.Redacted("SETUP_KEY"),
				STRIPE_WEBHOOK_SECRET: Config.Redacted("STRIPE_WEBHOOK_SECRET"),
				DELIVERY: Cloudflare.WorkerEntrypoint(deliveryWorker, "Senders"),
				TEST_APP: testAppWorker,
				TEST_APP_URL: testAppWorker.url.as<string>(),
			},
			dev: {
				port: 3002,
			},
		});
		const serverWorker = yield* server;
		const webWorker = yield* Cloudflare.Website.Vite("web", {
			rootDir: "../../apps/web",
			assets: {
				htmlHandling: "auto-trailing-slash",
				notFoundHandling: "single-page-application",
			},
			env: {
				VITE_SERVER_URL: serverWorker.url.as<string>(),
			},
			dev: {
				port: 3001,
			},
		});

		return {
			web: webWorker.url,
			server: serverWorker.url,
			intake: intakeWorker.url,
			testApp: testAppWorker.url,
		};
	}),
);
