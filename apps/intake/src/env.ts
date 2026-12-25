export type IntakeEnv = {
	DB: D1Database;
	/** Part of the intake address, so strangers can't fill the database. */
	INTAKE_KEY: string;
	/** Used until the secret is changed for the first time. */
	STRIPE_WEBHOOK_SECRET: string;
	/** Needed to change a secret or clear held events. */
	SETUP_KEY: string;
	DELIVERY: {
		wake(appIds: string[]): Promise<void>;
		setSecret(source: string, secret: string): Promise<void>;
		listHeld(source: string): Promise<unknown[]>;
		clearHeld(source: string, ids: string[]): Promise<number>;
		// The delivery Worker checks what a person chose.
		previewReplay(choice: unknown): Promise<object>;
		startReplay(id: string, choice: unknown, expected: number): Promise<object>;
		stopReplay(id: string): Promise<object | null>;
		replayProgress(id: string): Promise<object | null>;
		listOutages(): Promise<unknown[]>;
	};
	TEST_APP: Fetcher;
	TEST_APP_URL: string;
};
