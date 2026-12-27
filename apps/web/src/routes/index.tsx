import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { memo, useState } from "react";

import { AppCards } from "@/components/app-card";
import { BarKey } from "@/components/bars";
import {
	Button,
	HEADLINE_SIZE,
	PARTS,
	Problem,
	Section,
	Title,
} from "@/components/basics";
import { EventCells, EventTable } from "@/components/event-line";
import { FirstSteps } from "@/components/first-steps";
import { Icon } from "@/components/icon";
import { pillsOf } from "@/components/pills";
import { Roll } from "@/components/roll";
import { SendNeeded } from "@/components/send-again";
import { count, duration, time, useNow } from "@/lib/format";
import {
	ALERT_ADDRESS,
	appState,
	headline,
	whatNeedsYou,
	whatNext,
} from "@/lib/now";
import { orpc, queryClient } from "@/lib/orpc";
import {
	type App,
	isDown,
	type Overview,
	useLatest,
	useOverview,
} from "@/lib/overview";
import { statusParts, whyFailing } from "@/lib/status";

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
	const troubled = apps.filter(isTroubled);
	const waiting = apps.filter((app) => app.waiting > 0);
	return (
		<div className={PARTS}>
			<Title name="Now" className={`mb-10 sm:mb-12 ${HEADLINE_SIZE}`}>
				<Roll>{headline(data, now)}</Roll>
			</Title>
			{!somethingDown && <FirstSteps hasLink />}
			<Section title="Apps">
				<AppCards apps={apps} now={now} />
				{apps.length > 0 && (events.data?.length ?? 0) > 0 && (
					<div className="pt-2">
						<BarKey
							isSmall
							// The colour of those that wait right now, if any do.
							isDown={(waiting.length > 0 ? waiting : apps).some(isDown)}
							needsYou={apps.some((app) => app.needs_you > 0)}
							waiting={waiting.length > 0}
						/>
					</div>
				)}
				{troubled.length > 0 && (
					<ul className="panel divide-line mt-8 divide-y">
						{troubled.map((app) => (
							<li key={app.id} className="space-y-5 p-5 sm:p-7">
								<AppLine app={app} overview={data} now={now} />
								<Trouble app={app} overview={data} now={now} />
							</li>
						))}
					</ul>
				)}
			</Section>
			{somethingDown && <FirstSteps hasLink />}
			<div className="grid grid-cols-[minmax(0,1fr)] gap-18 sm:gap-24">
				<Latest />
				<div className="grid gap-18 empty:hidden sm:gap-24 lg:grid-cols-2 lg:gap-16">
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

/** An app that needs a look, and how it is doing. What to do comes below it. */
function AppLine(props: { app: App; overview: Overview; now: number }) {
	const { app, overview, now } = props;
	return (
		<div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
			<h3 className="heading min-w-0 text-xl break-words">{app.name}</h3>
			<p className={isDown(app) ? "text-down font-medium" : "text-soft"}>
				{appState(app, overview, now)}
			</p>
		</div>
	);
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
					<p>{whatNext(app, overview)}</p>
					<AlertState app={app} overview={overview} now={now} />
				</>
			)}
			{app.needs_you > 0 && <p>{whatNeedsYou(app)}</p>}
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
				{app.needs_you > 0 && <SendNeeded app={app} />}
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

function AlertState(props: { app: App; overview: Overview; now: number }) {
	const { app, overview, now } = props;
	const alerted = app.outage?.alerted_at;
	const isSoon = !alerted && app.alert_at && app.alert_at <= now;
	if (!alerted && !app.alert_at) return null;
	return (
		<p className="text-soft text-sm lg:w-max">
			{alerted
				? `We wrote an alert at ${time(alerted)}.`
				: isSoon
					? "The alert is about to be written."
					: `If it still fails at ${time(app.alert_at ?? now)}, you get an alert.`}
			{!isSoon && !overview.hasAlertChannel && (
				<>
					{" "}
					It only shows here, because no Slack or Discord is connected.{" "}
					<Link
						to="/setup"
						hash={ALERT_ADDRESS}
						hashScrollIntoView={false}
						className="link"
					>
						Connect one
					</Link>
				</>
			)}
		</p>
	);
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
	const { data, nameOf } = useOverview();
	const events = useLatest();
	// Those that come later slide in.
	const [first, setFirst] = useState<ReadonlySet<string>>();
	if (!first && events.data) {
		setFirst(new Set(events.data.map((event) => event.id)));
	}
	const downApps = new Set(data?.apps.filter(isDown).map((app) => app.id));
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
			{events.data && events.data.length > 0 && (
				<EventTable
					after={
						events.data.length > 5 && (
							<More to="/events" search={{}}>
								See all events
							</More>
						)
					}
				>
					{events.data.slice(0, 5).map((event) => (
						<li
							key={event.id}
							className={`relative flex px-4 sm:px-6 ${first && !first.has(event.id) ? "dropping" : ""}`}
						>
							<EventCells
								event={event}
								pills={pillsOf(statusParts(event, nameOf), downApps)}
								hasDay
							/>
						</li>
					))}
				</EventTable>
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
