import { capital, count, duration } from "./format";

type Delivery = {
	app: string;
	status: "waiting" | "delivered" | "needs_you" | "removed";
	attempts: number;
};

type Outage = {
	app: string;
	kind: "app_down" | "stuck_events";
	started_at: number;
	recovered_at: number | null;
	settled_at: number | null;
	events: number;
	customers: number;
};

type Counts = Record<
	"events" | "delivered" | "waiting" | "needs_you" | "removed",
	number
>;

export const HELD_REASONS: Record<string, string> = {
	signature_missing: "it has no signature",
	signature_wrong: "its signature doesn't match your secret",
	signature_too_old: "its signature is too old",
};

export function deliveryStatus({ status, attempts }: Omit<Delivery, "app">) {
	if (status === "delivered") return "delivered";
	if (status === "needs_you") return "needs you";
	if (status === "removed") return "not delivered, app removed";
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
	return byApp(event.deliveries, nameOf);
}

/** The same, but the apps have no name when it is the same at all of them. */
export function shortStatusOf(
	event: Parameters<typeof statusOf>[0],
	nameOf: (app: string) => string,
) {
	const [first, ...others] = event.deliveries.map(deliveryStatus);
	return !event.duplicate &&
		!event.held &&
		first &&
		others.every((one) => one === first)
		? capital(first)
		: statusOf(event, nameOf);
}

function byApp(deliveries: Delivery[], nameOf: (app: string) => string) {
	return deliveries
		.map((one) => ({ name: nameOf(one.app), text: deliveryStatus(one) }))
		.sort((a, b) => a.name.localeCompare(b.name))
		.map(({ name, text }) => `${name}: ${text}`)
		.join(" · ");
}

export function whatHappened(
	outage: Omit<Outage, "events" | "customers">,
	now: number,
) {
	const { app, kind, recovered_at, settled_at, started_at } = outage;
	if (kind === "stuck_events") return `Some events kept failing at ${app}`;
	if (recovered_at) {
		return `${app} was down for ${duration(recovered_at - started_at)}`;
	}
	return settled_at
		? `${app} was down for ${duration(settled_at - started_at)} until you removed it`
		: `${app} has been down for ${duration(now - started_at)}`;
}

/** Why an app is failing, for someone who doesn't know the codes. */
export function whyFailing(app: string, lastFailure: string | null) {
	if (!lastFailure) return null;
	const code = Number(lastFailure);
	if (!code) {
		return lastFailure.startsWith("No reply")
			? `${app} is too slow. ${lastFailure}, and that counts as a failure.`
			: `We can't reach ${app}. ${lastFailure}.`;
	}
	const meaning =
		code >= 500
			? "Something is broken inside it"
			: code === 404 || code === 410
				? "Nothing is at the address we send to"
				: code === 401 || code === 403
					? "It doesn't let us in"
					: code === 429
						? "It gets more requests than it accepts"
						: code >= 300 && code < 400
							? "It sends us to another address, and we don't follow"
							: "It doesn't accept what we send";
	return `${app} answers with error ${code}. ${meaning}.`;
}

/** The title of an outage report. */
export function outageTitle({
	kind,
	customers,
	events,
	app,
	...outage
}: Outage) {
	if (kind === "stuck_events") {
		return `${count(events, "event")} kept failing at ${app}.`;
	}
	const over = outage.recovered_at ?? outage.settled_at;
	const down = over ? "was down" : "is down";
	return customers > 0
		? `${count(customers, "customer")} paid while ${app} ${down}.`
		: `${count(events, "event")} held up while ${app} ${down}.`;
}

export function outageProgress({
	events,
	delivered,
	waiting,
	needs_you,
	removed,
}: Counts) {
	if (events > 0 && delivered === events) {
		return `All ${count(events, "event")} are delivered now.`;
	}
	const rest = [
		waiting > 0 && `${waiting} waiting`,
		needs_you > 0 && `${needs_you} ${needs_you === 1 ? "needs" : "need"} you`,
		removed > 0 && `${removed} not, because you removed the app`,
	].filter(Boolean);
	return `${delivered} of ${count(events, "event")} delivered${rest.length > 0 ? `, ${rest.join(", ")}` : ""}.`;
}
