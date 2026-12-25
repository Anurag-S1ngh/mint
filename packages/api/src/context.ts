import type { Choice, Preview, Progress } from "@mint/senders/replay";

type Failed = { error: string };

/** What the delivery Worker does for one sandbox. */
export type Delivery = {
	wake(appIds: string[]): Promise<void>;
	tryChannel(url: string): Promise<{ error: string | null }>;
	sendCode(app: {
		id: string;
		url: string;
		secret: string;
		code: string;
	}): Promise<{ status: number | null; error: string | null }>;
	setSecret(sandboxId: string, secret: string): Promise<void>;
	listHeld(sandboxId: string): Promise<HeldEvent[]>;
	clearHeld(sandboxId: string, ids: string[]): Promise<number>;
	previewReplay(sandboxId: string, choice: Choice): Promise<Preview | Failed>;
	startReplay(
		sandboxId: string,
		id: string,
		choice: Choice,
		expected: number,
	): Promise<Progress | Failed | null>;
	stopReplay(sandboxId: string, id: string): Promise<Progress | null>;
	replayProgress(sandboxId: string, id: string): Promise<Progress | null>;
};

export type HeldEvent = {
	id: string;
	event_id: string | null;
	received_at: number;
	held_reason: string | null;
	held_size: number | null;
	/** Still to be checked with the current secret. */
	checking: number;
};

export type Context = {
	db: D1Database;
	delivery: Delivery;
	intake: { fetch(url: string, init: RequestInit): Promise<Response> };
	/** Public addresses, without a slash at the end. */
	intakeUrl: string;
	testAppUrl: string;
	webUrl: string;
	/** The cookie of this browser, and how to change it. */
	key: string | null;
	setKey: (key: string) => void;
	/** Where the visitor connects from. Only ever stored as a hash. */
	network: string | null;
};
