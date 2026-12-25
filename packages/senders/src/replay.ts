/** What a person chose to send again. */
export type Choice = {
	/** Our IDs or the sender's. */
	events?: string[];
	outage?: string;
	/** Arrival time in milliseconds, `to` not included. */
	from?: number;
	to?: number;
	apps: string[];
	/** Events picked one by one are always sent. */
	includeDelivered?: boolean;
};

export type Preview = {
	/** How many sends it would be. */
	total: number;
	/** How many this replay may have: fewer once a demo has used some today. */
	most: number;
	tooMany: boolean;
	/** At the pace we send, if the apps keep up. */
	seconds: number;
	apps: {
		app: string;
		name: string;
		neverDelivered: number;
		deliveredBefore: number;
		/** Delivered before, and not sent again unless that is chosen. */
		leftOutDelivered: number;
		/** Already on their way. */
		leftOutWaiting: number;
		/** Not proven to come from the sender. */
		leftOutHeld: number;
	}[];
};

export type Progress = {
	id: string;
	stopped: boolean;
	apps: {
		app: string;
		total: number;
		delivered: number;
		/** Sent, but no success yet. We keep trying. */
		trying: number;
		/** Tried for 24 hours. */
		needsYou: number;
		queued: number;
		cancelled: number;
	}[];
};

export type Outage = {
	id: string;
	app: string;
	kind: "app_down" | "stuck_events";
	started_at: number;
	recovered_at: number | null;
	events: number;
	undelivered: number;
};
