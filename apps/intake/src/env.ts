export type IntakeEnv = {
	DB: D1Database;
	/** Part of the intake address, so strangers can't fill the database. */
	INTAKE_KEY: string;
	STRIPE_WEBHOOK_SECRET: string;
	DELIVERY: { wake(appIds: string[]): Promise<void> };
	TEST_APP: Fetcher;
	TEST_APP_URL: string;
};
