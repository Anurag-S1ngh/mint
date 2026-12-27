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

/**
 * Events as one app sees them. Without it at that app, an event is left out,
 * unless it was held: then it is at no app yet.
 */
export const onlyAt = <
	Event extends { held: number; deliveries: { app: string }[] },
>(
	events: Event[],
	app: string,
): Event[] =>
	events
		.map((event) => ({
			...event,
			deliveries: event.deliveries.filter((one) => one.app === app),
		}))
		.filter((event) => event.held || event.deliveries.length > 0);

/** What to say about an event, and which of its deliveries that is about. */
export type StatusPart = { text: string; deliveries: Delivery[] };

const SHORT: Record<Delivery["status"], string> = {
	needs_you: "needs you",
	waiting: "waiting",
	removed: "not delivered",
	delivered: "delivered",
};
/** The worst first. */
const WORST = Object.keys(SHORT);

/** `status` is null for an event that went to no app. */
export type ShortStatus = {
	name: string | null;
	text: string;
	status: Delivery["status"] | null;
	apps: string[];
};

/**
 * The same as `statusParts` in a word or two, the worst first. The event's own
 * page says the rest. With `isNamed` an app has its name even when it is the
 * same at all of them: when the others are left out, it has to say so.
 */
export function shortStatus(
	event: Pick<
		Parameters<typeof statusParts>[0],
		"held" | "duplicate" | "deliveries"
	>,
	nameOf: (app: string) => string,
	isNamed = false,
): ShortStatus[] {
	const { deliveries } = event;
	const none = (text: string) => [{ name: null, text, status: null, apps: [] }];
	if (event.duplicate) return none("arrived again");
	if (event.held) return none("held");
	const [first] = deliveries;
	if (!first) return none("no app wants it");
	const { status } = first;
	if (!isNamed && deliveries.every((one) => one.status === status)) {
		const apps = deliveries.map((one) => one.app);
		return [{ name: null, text: SHORT[status], status, apps }];
	}
	return deliveries
		.map(({ app, status }) => ({
			name: nameOf(app),
			text: SHORT[status],
			status,
			apps: [app],
		}))
		.sort(
			(a, b) =>
				WORST.indexOf(a.status) - WORST.indexOf(b.status) ||
				a.name.localeCompare(b.name),
		);
}

/**
 * What became of an event. The apps have no name when it is the same at all of
 * them.
 */
export function statusParts(
	event: {
		held: number;
		duplicate: number;
		held_reason: string | null;
		deliveries: Delivery[];
	},
	nameOf: (app: string) => string,
): StatusPart[] {
	const { deliveries } = event;
	const none = (text: string) => [{ text, deliveries: [] }];
	if (event.duplicate) return none("Arrived again, not sent again");
	if (event.held) {
		return none(
			`Held: ${HELD_REASONS[event.held_reason ?? ""] ?? "not confirmed"}`,
		);
	}
	const [first, ...others] = deliveries.map(deliveryStatus);
	if (!first) return none("Saved. No app wants it");
	if (others.every((one) => one === first)) {
		return [{ text: capital(first), deliveries }];
	}
	return deliveries
		.map((one) => ({ name: nameOf(one.app), one }))
		.sort((a, b) => a.name.localeCompare(b.name))
		.map(({ name, one }) => ({
			text: `${name}: ${deliveryStatus(one)}`,
			deliveries: [one],
		}));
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
