export type AlertKind =
	| "failing"
	| "still_failing"
	| "stuck_events"
	| "retries_stopped"
	| "recovered";

// Never put anything from an event in here: it can hold customers' details.

export function failingText(outage: {
	app: string;
	reminder: boolean;
	downFor: number;
	waiting: number;
	lastReply: string | null;
	/** Until the oldest event has waited 24 hours. */
	stopsIn: number | null;
}) {
	const { app, reminder, downFor, waiting, lastReply, stopsIn } = outage;
	return join(
		reminder
			? `${app} is still down after ${duration(downFor)}.`
			: `${app} has been failing for ${duration(downFor)}.`,
		waiting > 0 &&
			`${events(waiting)} ${waiting === 1 ? "is" : "are"} saved and waiting.`,
		lastReply && lastTry(lastReply),
		reminder && stopsIn !== null && stopsIn > 0
			? `We keep trying, but retries start to stop in ${duration(stopsIn)}.`
			: "We keep trying, so you don't need to resend anything.",
	);
}

export function stuckText(problem: {
	app: string;
	stuck: number;
	giveUpAfter: number;
	lastReply: string | null;
}) {
	const { app, stuck, giveUpAfter, lastReply } = problem;
	return join(
		`${events(stuck)} for ${app} ${stuck === 1 ? "keeps" : "keep"} failing, but others have got through.`,
		lastReply && lastTry(lastReply),
		`${stuck === 1 ? "It is" : "They are"} saved, and we keep trying for ${duration(giveUpAfter)} after an event arrives.`,
	);
}

export function retriesStoppedText(problem: {
	app: string;
	stopped: number;
	giveUpAfter: number;
	/** Null when the app itself is fine. */
	downFor: number | null;
}) {
	const { app, stopped, giveUpAfter, downFor } = problem;
	return join(
		downFor !== null && `${app} has been down for ${duration(downFor)}.`,
		`We have stopped retrying ${events(stopped)} for ${app} after ${duration(giveUpAfter)}.`,
		downFor !== null && "More will follow while it stays down.",
		`${stopped === 1 ? "It is" : "They are"} saved and ${stopped === 1 ? "needs" : "need"} you.`,
	);
}

export function recoveredText(outage: {
	app: string;
	downFor: number;
	delivered: number;
	waiting: number;
	stopped: number;
	giveUpAfter: number;
}) {
	const { app, downFor, delivered, waiting, stopped, giveUpAfter } = outage;
	const total = delivered + waiting + stopped;
	return join(
		`${app} is back after ${duration(downFor)}.`,
		delivered === total
			? `${total === 1 ? "The 1 waiting event was" : `All ${total} waiting events were`} delivered.`
			: `${delivered} of ${events(total)} delivered.`,
		waiting > 0 &&
			`${waiting} still waiting, and we keep trying ${waiting === 1 ? "it" : "them"}.`,
		stopped > 0 &&
			`We stopped retrying ${stopped} after ${duration(giveUpAfter)}. ${stopped === 1 ? "It is" : "They are"} saved and ${stopped === 1 ? "needs" : "need"} you.`,
	);
}

/** "30 seconds", "10 minutes", "1 h 12 min", "24 hours". */
export function duration(milliseconds: number) {
	const minutes = Math.floor(milliseconds / 60_000);
	if (minutes < 1) return `${Math.round(milliseconds / 1000)} seconds`;
	if (minutes < 60) return minutes === 1 ? "1 minute" : `${minutes} minutes`;
	if (minutes === 24 * 60) return "24 hours";
	const rest = minutes % 60;
	const hours = `${Math.floor(minutes / 60)} h`;
	return rest === 0 ? hours : `${hours} ${rest} min`;
}

/** `reply` is an HTTP status or why there was none. */
function lastTry(reply: string) {
	if (Number(reply)) return `Its last answer was error ${reply}.`;
	const limit = reply.match(/^No reply within (.+)$/)?.[1];
	return limit
		? `It didn't reply within ${limit}.`
		: `${reply.replace(/\.$/, "")}.`;
}

function events(count: number) {
	return count === 1 ? "1 event" : `${count} events`;
}

function join(...parts: (string | false | null)[]) {
	return parts.filter(Boolean).join(" ");
}
