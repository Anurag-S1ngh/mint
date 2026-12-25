import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { Button, Copy, Page, Problem, Section } from "@/components/basics";
import { who } from "@/components/event-line";
import { SendAgain } from "@/components/send-again";
import { count, duration, kind, money, size, time, useNow } from "@/lib/format";
import { type client, orpc } from "@/lib/orpc";
import { type App, isDown, useOverview } from "@/lib/overview";
import { HELD_REASONS } from "@/lib/status";

export const Route = createFileRoute("/events/$id")({
	component: () => <EventPage key={Route.useParams().id} />,
});

type Event = Awaited<ReturnType<typeof client.event>>;
type Delivery = Event["deliveries"][number];
type Try = Event["attempts"][number];

function EventPage() {
	const { id } = Route.useParams();
	const { data: overview, interval, nameOf } = useOverview();
	const { data: event, error } = useQuery(
		orpc.event.queryOptions({
			input: { id },
			// It may be on its way even when nothing else is.
			refetchInterval: ({ state }) =>
				state.data?.deliveries.some((one) => one.status === "waiting")
					? 2500
					: interval,
		}),
	);
	const now = useNow();
	if (!event) {
		return error ? (
			<Page name="Event" title="We can't show this event">
				<Problem error={error} />
				<Link className="underline" to="/events">
					See all events
				</Link>
			</Page>
		) : (
			<p>Loading…</p>
		);
	}
	const appsWith = (status: Delivery["status"]) =>
		event.deliveries
			.filter((one) => one.status === status)
			.map((one) => one.app_id);
	const deliveries = [...event.deliveries].sort((a, b) =>
		nameOf(a.app_id).localeCompare(nameOf(b.app_id)),
	);
	return (
		<Page
			name={who(event)}
			title={sentence(event, deliveries, overview?.apps ?? [], nameOf)}
		>
			<Facts event={event} />
			{deliveries.map((delivery) => (
				<Section key={delivery.app_id} title={nameOf(delivery.app_id)}>
					<Tries
						delivery={delivery}
						tries={event.attempts.filter((a) => a.app_id === delivery.app_id)}
						now={now}
					/>
				</Section>
			))}
			{event.verified_at && overview && (
				<Section title="Send it again">
					<SendAgain
						which={{ events: [event.id] }}
						apps={overview.apps}
						to={appsWith("needs_you")}
						waitingFor={appsWith("waiting")}
					/>
				</Section>
			)}
			<Content event={event} />
		</Page>
	);
}

/** Good news first, then what is missing and why. */
function sentence(
	event: Event,
	deliveries: Delivery[],
	apps: App[],
	nameOf: (id: string) => string,
) {
	if (event.duplicate_of) return "This arrived again, so we didn't send it.";
	if (!event.verified_at) {
		return `Held, because ${HELD_REASONS[event.held_reason ?? ""] ?? "we couldn't confirm it"}. We saved it and sent it to no app.`;
	}
	if (deliveries.length === 0) return "Saved. No app wants this kind of event.";
	const names = (status: Delivery["status"]) =>
		deliveries
			.filter((one) => one.status === status)
			.map((one) => nameOf(one.app_id));
	const got = names("delivered");
	const parts = got.length > 0 ? [`${and(got)} got it.`] : [];
	for (const status of ["waiting", "needs_you", "removed"] as const) {
		for (const delivery of deliveries.filter((d) => d.status === status)) {
			const tries = event.attempts.filter(
				(one) => one.app_id === delivery.app_id && one.finished_at,
			);
			const last = tries.at(-1);
			const name = nameOf(delivery.app_id);
			const app = apps.find((one) => one.id === delivery.app_id);
			const tried = last
				? `: ${count(tries.length, "try", "tries")}, ${failure(last)}`
				: "";
			parts.push(
				status === "removed"
					? `${name} didn't get it before you removed it.`
					: status === "needs_you"
						? `${name} didn't get it, and we stopped trying${tried}.`
						: app && isDown(app)
							? `${name} is down${tried}. This event sends by itself once ${name} works again.`
							: last
								? `${name} doesn't have it yet${tried}. We try again by ourselves.`
								: `It is on its way to ${name}.`,
			);
		}
	}
	return parts.join(" ");
}

const and = (names: string[]) =>
	names.length < 2
		? names.join()
		: `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

const TOO_SLOW = /^No reply within (.+)$/;

/** What went wrong in a try, to go on after a comma. */
function failure({ http_status, error }: Try) {
	if (http_status) return `last answer ${http_status}`;
	const limit = error?.match(TOO_SLOW)?.[1];
	if (limit) return `it didn't reply within ${limit}`;
	return error ? `last problem: ${error}` : "it didn't reply";
}

function outcome(one: Try, finishedAt: number) {
	const took = `${(finishedAt - one.started_at).toLocaleString()} ms`;
	if (one.http_status) {
		const word = one.http_status < 300 ? "Got it" : "Failed";
		return `${word}: ${one.http_status} after ${took}`;
	}
	const limit = one.error?.match(TOO_SLOW)?.[1];
	if (limit) return `Failed: it didn't reply within ${limit}`;
	return `Failed: ${one.error ?? "no reply"} after ${took}`;
}

function Facts({ event }: { event: Event }) {
	const facts = [
		["What", kind(event.type)],
		["Customer", event.name],
		["Email", event.email],
		["Order", event.order_number],
		["Amount", money(event.amount, event.currency)],
		["Arrived", time(event.received_at)],
		["Event ID", event.event_id ?? "None, so we gave it one"],
		["Mint's ID", event.id],
		event.test === 1 && [
			"Test",
			"Sent to the test address, without a signature",
		],
		event.duplicates > 0 && [
			"Arrived again",
			`${count(event.duplicates, "time")}, counted once`,
		],
	].filter(
		(fact): fact is [string, string] => fact !== false && fact[1] !== null,
	);
	return (
		<dl className="grid grid-cols-[6.5rem_1fr] gap-x-4 gap-y-1">
			{facts.map(([name, value]) => (
				<div key={name} className="contents">
					<dt className="text-neutral-600">{name}</dt>
					<dd dir="auto" className="min-w-0 break-words">
						{value}
					</dd>
				</div>
			))}
		</dl>
	);
}

function Tries(props: { delivery: Delivery; tries: Try[]; now: number }) {
	const { delivery, tries, now } = props;
	const { data } = useOverview();
	const paused = data?.apps.find(
		(app) => app.id === delivery.app_id,
	)?.paused_at;
	const wait = delivery.due_at - now;
	return (
		<>
			<ol className="divide-y divide-neutral-200">
				{tries.map((one) => (
					<li key={one.number} className="py-2">
						<p>
							{one.finished_at
								? outcome(one, one.finished_at)
								: now - one.started_at < 60_000
									? "Waiting for its answer…"
									: "We stopped before it answered, so we try again"}
						</p>
						<p className="text-sm text-neutral-600">
							{time(one.started_at, true)}
							{one.replay_id && " · you sent it again"}
						</p>
						{one.reply && (
							<p className="font-mono text-sm break-all">{one.reply}</p>
						)}
					</li>
				))}
			</ol>
			{delivery.status === "waiting" && (
				<p className="text-sm">
					{paused
						? "Nothing to do: it is sent as soon as this app works again."
						: wait > 0
							? `Next try in ${duration(wait)}.`
							: "About to be sent."}
				</p>
			)}
			{delivery.status === "removed" && (
				<p className="text-sm">
					You removed this app, so we stopped sending to it.
				</p>
			)}
			{delivery.status === "needs_you" && (
				<p className="text-sm">
					We kept trying for{" "}
					{duration((delivery.stopped_at ?? now) - delivery.created_at)} and
					stopped. Fix the app, then send it again.
				</p>
			)}
		</>
	);
}

/** A very long one would push everything else away and slow the page down. */
const SHOWN = 1500;

function Content({ event }: { event: Event }) {
	const [whole, setWhole] = useState(false);
	const text = readable(event.body);
	return (
		<Section title="What arrived">
			<div className="flex flex-wrap items-center gap-3">
				<Copy text={event.body} label="Copy the event" />
				<span className="text-sm">
					{size(new TextEncoder().encode(event.body).length)}
				</span>
			</div>
			<pre className="max-h-[70vh] overflow-auto rounded border border-neutral-300 p-3 text-sm break-words whitespace-pre-wrap">
				{whole ? text : text.slice(0, SHOWN)}
				{!whole && text.length > SHOWN && "…"}
			</pre>
			{text.length > SHOWN && (
				<Button aria-expanded={whole} onClick={() => setWhole(!whole)}>
					{whole ? "Show less" : "Show all of it"}
				</Button>
			)}
		</Section>
	);
}

function readable(body: string) {
	try {
		return JSON.stringify(JSON.parse(body), null, 2);
	} catch {
		return body;
	}
}
