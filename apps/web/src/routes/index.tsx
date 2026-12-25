import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { Button, Page, Problem, Section } from "@/components/basics";
import { EventLine } from "@/components/event-line";
import { FirstSteps } from "@/components/first-steps";
import { count, duration, time, useNow } from "@/lib/format";
import { orpc, queryClient } from "@/lib/orpc";
import { type App, type Overview, useOverview } from "@/lib/overview";
import { statusOf, whyFailing } from "@/lib/status";

export const Route = createFileRoute("/")({ component: Now });

function Now() {
	const { data } = useOverview();
	const now = useNow();
	if (!data) return null;
	const troubled = data.apps.filter(
		(app) => app.failing_since || app.needs_you > 0 || app.stuck,
	);
	return (
		<Page name="Now" title={headline(data, now)}>
			<FirstSteps />
			{troubled.map((app) => (
				<Trouble key={app.id} app={app} overview={data} now={now} />
			))}
			{data.stripe.held > 0 && (
				<Section title="Held">
					<p>
						We couldn't confirm that {count(data.stripe.held, "event")} came
						from Stripe. We saved {data.stripe.held === 1 ? "it" : "them"} but
						sent nothing on.
					</p>
					<More to="/events" search={{ status: "held" }}>
						See what is held
					</More>
				</Section>
			)}
			<Section title="Apps">
				<ul className="divide-y divide-neutral-200">
					{data.apps.map((app) => (
						<li key={app.id} className="py-2">
							<p className="font-medium">{app.name}</p>
							<p className="text-sm">
								{appState(app, data.waits.probeEvery, now)}
							</p>
						</li>
					))}
				</ul>
			</Section>
			<LastOutage />
			<Latest />
		</Page>
	);
}

/** The one thing to know, in a sentence. */
function headline({ apps, stripe }: Overview, now: number) {
	const failing = apps.filter((app) => app.failing_since);
	const [first] = failing;
	const sum = (of: App[], what: "waiting" | "needs_you") =>
		of.reduce((total, app) => total + app[what], 0);
	const waiting = sum(failing, "waiting");
	const saved =
		waiting > 0
			? `${count(waiting, "event")} ${waiting === 1 ? "is" : "are"} saved and waiting.`
			: "Nothing is waiting for it.";
	if (first && failing.length === 1) {
		return `${first.name} has been failing for ${duration(now - failingSince(first, now))}. ${saved}`;
	}
	if (first) return `${failing.length} apps are failing. ${saved}`;
	const needsYou = sum(apps, "needs_you");
	if (needsYou > 0) {
		return `${count(needsYou, "event")} ${needsYou === 1 ? "needs" : "need"} you.`;
	}
	const stuck = apps.find((app) => app.stuck);
	if (stuck) return `Some events keep failing at ${stuck.name}.`;
	if (stripe.held > 0) {
		return `${count(stripe.held, "event")} from Stripe ${stripe.held === 1 ? "is" : "are"} held.`;
	}
	return "Nothing needs you.";
}

const failingSince = (app: App, now: number) =>
	app.outage?.started_at ?? app.failing_since ?? now;

function appState(app: App, probeEvery: number, now: number) {
	if (app.paused_at && app.waiting === 0) {
		return "Down. We try it again with the next event.";
	}
	if (app.paused_at) {
		const next = (app.next_probe_at ?? now) - now;
		return `Down. We try it every ${duration(probeEvery)}, ${next > 0 ? `next in ${duration(next)}` : "right now"}.`;
	}
	if (app.failing_since) return "The last tries failed. We keep trying.";
	if (app.waiting > 0)
		return `Working. Sending ${count(app.waiting, "event")}.`;
	return "Working. It has everything we sent it.";
}

function Trouble(props: { app: App; overview: Overview; now: number }) {
	const { app, overview, now } = props;
	const tryNow = useMutation(
		orpc.tryNow.mutationOptions({
			onSettled: () => queryClient.invalidateQueries(),
		}),
	);
	const outage = app.outage ?? app.stuck;
	return (
		<Section title={app.name}>
			{app.failing_since && (
				<>
					<p>{whyFailing(app.name, app.last_failure)}</p>
					<p>
						{app.waiting > 0
							? "Nothing is lost. The waiting events send by themselves as soon as it works again, so you don't need to do anything here."
							: "We find out whether it works again when the next event goes to it."}
					</p>
					<p className="text-sm">{alertState(app, overview, now)}</p>
				</>
			)}
			{app.needs_you > 0 && (
				<p>
					We stopped retrying {count(app.needs_you, "event")}.{" "}
					{app.needs_you === 1 ? "It is" : "They are"} saved. Fix the app, then
					send {app.needs_you === 1 ? "it" : "them"} again.
				</p>
			)}
			{app.stuck && !app.failing_since && (
				<p>Some events keep failing here while others get through.</p>
			)}
			<div className="flex flex-wrap items-center gap-x-5 gap-y-2">
				{app.failing_since && app.waiting > 0 && (
					<Button
						disabled={tryNow.isPending}
						onClick={() => tryNow.mutate({ app: app.id })}
					>
						{tryNow.isPending ? "Trying…" : "Try it now"}
					</Button>
				)}
				{app.needs_you > 0 && (
					<More to="/events" search={{ app: app.id, status: "needs_you" }}>
						See what needs you
					</More>
				)}
				{app.waiting > 0 && (
					<More to="/events" search={{ app: app.id, status: "waiting" }}>
						See what is waiting
					</More>
				)}
				{outage && (
					<Link
						to="/outages/$id"
						params={{ id: outage.id }}
						className="flex min-h-11 items-center underline"
					>
						Who is affected
					</Link>
				)}
			</div>
			<Problem error={tryNow.error} />
		</Section>
	);
}

function alertState(app: App, { hasAlertChannel }: Overview, now: number) {
	const alerted = app.outage?.alerted_at;
	const place = hasAlertChannel
		? ""
		: " It only shows here, because no Slack or Discord is connected.";
	if (alerted) return `We wrote an alert at ${time(alerted)}.${place}`;
	if (!app.alert_at) return null;
	if (app.alert_at <= now) return "The alert is about to be written.";
	return `If it still fails at ${time(app.alert_at)}, you get an alert.${place}`;
}

function LastOutage() {
	const { interval } = useOverview();
	const { data } = useQuery(
		orpc.outages.queryOptions({ refetchInterval: interval }),
	);
	const last = data?.find((outage) => outage.recovered_at);
	if (!last?.recovered_at) return null;
	return (
		<Section title="Last outage">
			<p>
				{last.kind === "app_down"
					? `${last.app} was down for ${duration(last.recovered_at - last.started_at)}${last.sped_up ? " with time sped up" : ""} and came back at ${time(last.recovered_at)}. `
					: `Some events kept failing at ${last.app}. `}
				{last.delivered} of {count(last.events, "event")} delivered.
			</p>
			<Link
				to="/outages/$id"
				params={{ id: last.id }}
				className="flex min-h-11 items-center underline"
			>
				See its report
			</Link>
		</Section>
	);
}

function Latest() {
	const { interval, nameOf } = useOverview();
	const events = useQuery(
		orpc.events.queryOptions({ input: {}, refetchInterval: interval }),
	);
	return (
		<Section title="Latest events">
			<Problem error={events.error} />
			{events.isPending && <p>Loading…</p>}
			{events.data?.length === 0 && (
				<p>
					None yet.{" "}
					<Link className="underline" to="/test">
						Send some from the test bench
					</Link>
				</p>
			)}
			<ul className="divide-y divide-neutral-200">
				{events.data?.slice(0, 5).map((event) => (
					<li key={event.id}>
						<EventLine event={event} status={statusOf(event, nameOf)} />
					</li>
				))}
			</ul>
			{(events.data?.length ?? 0) > 5 && (
				<More to="/events" search={{}}>
					See all events
				</More>
			)}
		</Section>
	);
}

function More(props: {
	to: "/events";
	search: { app?: string; status?: "held" | "needs_you" | "waiting" };
	children: string;
}) {
	return (
		<Link {...props} className="flex min-h-11 items-center underline">
			{props.children}
		</Link>
	);
}
