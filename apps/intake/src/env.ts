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
		setSecret(sandboxId: string, secret: string): Promise<void>;
		listHeld(sandboxId: string): Promise<unknown[]>;
		clearHeld(sandboxId: string, ids: string[]): Promise<number>;
		// The delivery Worker checks what a person chose.
		previewReplay(sandboxId: string, choice: unknown): Promise<object>;
		startReplay(
			sandboxId: string,
			id: string,
			choice: unknown,
			expected: number,
		): Promise<object>;
		stopReplay(sandboxId: string, id: string): Promise<object | null>;
		replayProgress(sandboxId: string, id: string): Promise<object | null>;
		listOutages(sandboxId: string): Promise<unknown[]>;
	};
	TEST_APP_URL: string;
};
