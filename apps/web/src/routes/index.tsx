import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { memo } from "react";

import { BarKey, Bars } from "@/components/bars";
import {
	Button,
	HEADLINE,
	PARTS,
	Problem,
	Section,
	Title,
} from "@/components/basics";
import { EventLine, type EventRow } from "@/components/event-line";
import { FirstSteps } from "@/components/first-steps";
import { Icon } from "@/components/icon";
import { Roll } from "@/components/roll";
import { count, duration, time, useNow } from "@/lib/format";
import { orpc, queryClient } from "@/lib/orpc";
import {
	type App,
	isDown,
	type Overview,
	useLatest,
	useOverview,
} from "@/lib/overview";
import { statusOf, whyFailing } from "@/lib/status";

export const Route = createFileRoute("/")({ component: Now });

function Now() {
	const { data } = useOverview();
	const now = useNow();
	const events = useLatest();
	if (!data) return null;
	const isTroubled = (app: App) =>
		Boolean(app.failing_since || app.needs_you > 0 || app.stuck);
	const somethingDown = data.apps.some(isDown);
	// What needs a look comes first. The others keep their order.
	const apps = data.apps.toSorted(
		(a, b) => Number(isTroubled(b)) - Number(isTroubled(a)),
	);
	return (
		<div className={PARTS}>
			<Title name="Now" className={`mb-10 sm:mb-12 ${HEADLINE}`}>
				<Roll>{headline(data, now)}</Roll>
			</Title>
			{!somethingDown && <FirstSteps />}
			<Section title="Apps">
				{(events.data?.length ?? 0) > 0 && (
					<BarKey
						isDown={somethingDown}
						needsYou={apps.some((app) => app.needs_you > 0)}
						waiting={apps.some((app) => app.waiting > 0)}
					/>
				)}
				<ul className="panel divide-line divide-y">
					{apps.map((app) => (
						<li key={app.id} className="space-y-5 p-5 sm:p-7">
							<AppLine app={app} overview={data} now={now} />
							{isTroubled(app) && (
								<Trouble app={app} overview={data} now={now} />
							)}
						</li>
					))}
				</ul>
			</Section>
			<div className="grid gap-14 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-16">
				<Latest />
				<div className={PARTS}>
					{somethingDown && <FirstSteps />}
					<LastOutage />
					{data.stripe.held > 0 && (
						<Section title="Held">
							<p>
								We couldn't confirm that {count(data.stripe.held, "event")} came
								from Stripe. We saved {data.stripe.held === 1 ? "it" : "them"}{" "}
								but sent nothing on.
							</p>
							<More to="/events" search={{ status: "held" }}>
								See what is held
							</More>
						</Section>
					)}
				</div>
			</div>
		</div>
	);
}

/** Always the same one, so the bars see that nothing changed. */
const NONE: EventRow[] = [];

/** An app, how it is doing, and its latest events as bars. */
function AppLine(props: { app: App; overview: Overview; now: number }) {
	const { app, overview, now } = props;
	const events = useLatest();
	const state = appState(app, overview.waits.probeEvery, now);
	return (
		<>
			<div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
				<h3 className="heading text-xl">{app.name}</h3>
				<p className={isDown(app) ? "text-down font-medium" : "text-soft"}>
					{state}
				</p>
			</div>
			<Bars app={app.id} events={events.data ?? NONE} isDown={isDown(app)} />
		</>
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
		<div className="max-w-2xl space-y-4">
			{app.failing_since && (
				<>
					<p>{whyFailing(app.name, app.last_failure)}</p>
					<p>
						{app.waiting > 0
							? "Nothing is lost. The waiting events send by themselves as soon as it works again, so you don't need to do anything here."
							: "We find out whether it works again when the next event goes to it."}
					</p>
					<p className="text-soft text-sm">{alertState(app, overview, now)}</p>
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
						primary
						disabled={tryNow.isPending}
						onClick={() => tryNow.mutate({ app: app.id })}
					>
						<Icon name="again" />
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
						className="text-blue flex min-h-11 items-center font-medium underline underline-offset-4"
					>
						Who is affected
					</Link>
				)}
			</div>
			<Problem error={tryNow.error} />
		</div>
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

// The clock of this page ticks every second. These don't show it.
const LastOutage = memo(function LastOutage() {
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
				className="text-blue flex min-h-11 items-center font-medium underline underline-offset-4"
			>
				See its report
			</Link>
		</Section>
	);
});

const Latest = memo(function Latest() {
	const { nameOf } = useOverview();
	const events = useLatest();
	return (
		<Section title="Latest events">
			<Problem error={events.error} />
			{events.isPending && <p>Loading…</p>}
			{events.data?.length === 0 && (
				<p>
					None yet.{" "}
					<Link className="text-blue underline" to="/test">
						Send some from the test bench
					</Link>
				</p>
			)}
			<ul className="divide-line divide-y">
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
});

function More(props: {
	to: "/events";
	search: { app?: string; status?: "held" | "needs_you" | "waiting" };
	children: string;
}) {
	return (
		<Link
			{...props}
			className="text-blue flex min-h-11 items-center font-medium underline underline-offset-4"
		>
			{props.children}
		</Link>
	);
}
