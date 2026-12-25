import { count, duration } from "./format";

type Delivery = {
	app: string;
	status: "waiting" | "delivered" | "needs_you";
	attempts: number;
};

export const HELD_REASONS: Record<string, string> = {
	signature_missing: "it has no signature",
	signature_wrong: "its signature doesn't match your secret",
	signature_too_old: "its signature is too old",
};

export function deliveryStatus({ status, attempts }: Omit<Delivery, "app">) {
	if (status === "delivered") return "delivered";
	if (status === "needs_you") return "needs you";
	return attempts === 0
		? "waiting"
		: `waiting after ${count(attempts, "try", "tries")}`;
}

/** What became of an event, in one line. */
export function statusOf(
	event: {
		held: number;
		duplicate: number;
		held_reason: string | null;
		deliveries: Delivery[];
	},
	nameOf: (app: string) => string,
) {
	if (event.duplicate) return "Arrived again, not sent again";
	if (event.held) {
		return `Held: ${HELD_REASONS[event.held_reason ?? ""] ?? "not confirmed"}`;
	}
	if (event.deliveries.length === 0) return "Saved. No app wants it";
	return event.deliveries
		.map((one) => ({ name: nameOf(one.app), text: deliveryStatus(one) }))
		.sort((a, b) => a.name.localeCompare(b.name))
		.map(({ name, text }) => `${name}: ${text}`)
		.join(" · ");
}

export function whatHappened(
	outage: {
		app: string;
		kind: "app_down" | "stuck_events";
		started_at: number;
		recovered_at: number | null;
	},
	now: number,
) {
	const { app, kind, recovered_at, started_at } = outage;
	if (kind === "stuck_events") return `Some events kept failing at ${app}`;
	return recovered_at
		? `${app} was down for ${duration(recovered_at - started_at)}`
		: `${app} has been down for ${duration(now - started_at)}`;
}
