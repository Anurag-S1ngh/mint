import { count, duration } from "./format";
import type { App, Overview } from "./overview";

const sum = (apps: App[], what: "waiting" | "needs_you") =>
	apps.reduce((total, app) => total + app[what], 0);

/** Not after one failure: that can be about one event. */
export const isDown = (app: App) => Boolean(app.paused_at ?? app.outage);

/** The start of the browser tab's name while something is wrong. */
export function tabNote({ apps }: Pick<Overview, "apps">) {
	const forYou = needsYou({ apps });
	if (forYou > 0) return `(${forYou}) `;
	const [first, ...others] = apps.filter(isDown);
	if (!first) return "";
	return others.length > 0
		? `${others.length + 1} apps are down · `
		: `${first.name} is down · `;
}

/** The end of the address that leads to where alerts are connected. */
export const ALERT_ADDRESS = "alert-address";

/** While some events need you, the page never says that all is well. */
export const needsYou = ({ apps }: Pick<Overview, "apps">) =>
	sum(apps, "needs_you");

/** The one thing to know, in a sentence. */
export function headline(
	overview: Pick<Overview, "apps" | "stripe">,
	now: number,
) {
	const { apps, stripe } = overview;
	const failing = apps.filter((app) => app.failing_since);
	const [first] = failing;
	const forYou = needsYou(overview);
	const needs = `${count(forYou, "event")} ${forYou === 1 ? "needs" : "need"} you`;
	if (first) {
		const what =
			failing.length === 1
				? `${first.name} has been failing for ${duration(now - failingSince(first, now))}`
				: `${failing.length} apps are failing`;
		const waiting = sum(failing, "waiting");
		const are = waiting === 1 ? "is" : "are";
		if (forYou > 0) {
			return waiting > 0
				? `${what}. ${needs} and ${waiting} ${are} saved and waiting.`
				: `${what}. ${needs}.`;
		}
		return waiting > 0
			? `${what}. ${count(waiting, "event")} ${are} saved and waiting.`
			: `${what}. Nothing is waiting for it.`;
	}
	if (forYou > 0) return `${needs}.`;
	const stuck = apps.find((app) => app.stuck);
	if (stuck) return `Some events keep failing at ${stuck.name}.`;
	if (stripe.held > 0) {
		return `${count(stripe.held, "event")} from Stripe ${stripe.held === 1 ? "is" : "are"} held.`;
	}
	return "Nothing needs you.";
}

const failingSince = (app: App, now: number) =>
	app.outage?.started_at ?? app.failing_since ?? now;

/** How an app is doing, in a word or two. */
export function cardState(app: App) {
	if (app.needs_you > 0) return "Needs you";
	return app.waiting > 0 || app.failing_since || app.stuck
		? "Waiting"
		: "Working";
}

/** How an app is doing. */
export function appState(
	app: App,
	overview: Pick<Overview, "apps" | "waits">,
	now: number,
) {
	if (app.paused_at && app.waiting === 0) {
		return "Down. We try it again with the next event.";
	}
	if (app.paused_at) {
		const next = (app.next_probe_at ?? now) - now;
		return `Down. We try it every ${duration(overview.waits.probeEvery)}, ${next > 0 ? `next in ${duration(next)}` : "right now"}.`;
	}
	if (app.failing_since) return "The last tries failed. We keep trying.";
	if (app.waiting > 0)
		return `Working. Sending ${count(app.waiting, "event")}.`;
	return needsYou(overview) > 0
		? "Working."
		: "Working. It has everything we sent it.";
}

/** What happens next at an app that fails. */
export function whatNext(app: App, overview: Pick<Overview, "apps">) {
	if (app.waiting === 0) {
		return "We find out whether it works again when the next event goes to it.";
	}
	const calm =
		"Nothing is lost. The waiting events send by themselves as soon as it works again";
	return needsYou(overview) > 0
		? `${calm}.`
		: `${calm}, so you don't need to do anything here.`;
}

/** What to do about the events we stopped retrying at an app. */
export function whatNeedsYou(app: App) {
	const one = app.needs_you === 1;
	const isWorking = !app.failing_since && !app.stuck;
	const stopped = `We stopped retrying ${count(app.needs_you, "event")}. ${one ? "It is" : "They are"} saved.`;
	return isWorking
		? `${stopped} You can send ${one ? "it" : "them"} again now.`
		: `${stopped} Fix the app, then send ${one ? "it" : "them"} again.`;
}
