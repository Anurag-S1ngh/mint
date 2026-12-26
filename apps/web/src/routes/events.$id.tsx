import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { memo, useState } from "react";

import {
	Button,
	Copy,
	PARTS,
	Page,
	Problem,
	Section,
} from "@/components/basics";
import { who } from "@/components/event-line";
import { SendAgain } from "@/components/send-again";
import { type Moment, Timeline } from "@/components/timeline";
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
	const needsYou = event?.deliveries.some((one) => one.status === "needs_you");
	// Stays there once it was sent, or what became of it would jump away.
	const [isSendFirst, setIsSendFirst] = useState(false);
	if (needsYou && !isSendFirst) setIsSendFirst(true);
	if (!event) {
		return error ? (
			<Page name="Event" title="We can't show this event">
				<Problem error={error} />
				<Link className="link" to="/events">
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
	const { title, more } = sentence(
		event,
		deliveries,
		overview?.apps ?? [],
		nameOf,
	);
	const sendAgain = event.verified_at && overview && (
		<Section title="Send it again">
			<SendAgain
				which={{ events: [event.id] }}
				apps={overview.apps}
				to={appsWith("needs_you")}
				waitingFor={appsWith("waiting")}
			/>
		</Section>
	);
	return (
		<Page
			name={who(event)}
			above={[who(event), kind(event.type), money(event.amount, event.currency)]
				.filter(Boolean)
				.join(" · ")}
			title={title}
			below={more && <p className="text-lg">{more}</p>}
		>
			<div
				className={
					event.verified_at
						? "grid gap-18 sm:gap-24 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-16"
						: "max-w-2xl"
				}
			>
				<div className={`min-w-0 ${PARTS}`}>
					{isSendFirst && sendAgain}
					{deliveries.map((delivery) => (
						<Section key={delivery.app_id} title={nameOf(delivery.app_id)}>
							<History
								event={event}
								delivery={delivery}
								app={overview?.apps.find((one) => one.id === delivery.app_id)}
								now={now}
							/>
						</Section>
					))}
					{!isSendFirst && sendAgain}
				</div>
				<Facts event={event} />
			</div>
			<Content event={event} />
		</Page>
	);
}

/** Good news first, then what is missing. `more` says why, and what is next. */
function sentence(
	event: Event,
	deliveries: Delivery[],
	apps: App[],
	nameOf: (id: string) => string,
): { title: string; more?: string } {
	if (event.duplicate_of) {
		return { title: "This arrived again, so we didn't send it." };
	}
	if (!event.verified_at) {
		return {
			title: `Held, because ${HELD_REASONS[event.held_reason ?? ""] ?? "we couldn't confirm it"}.`,
			more: "We saved it and sent it to no app.",
		};
	}
	if (deliveries.length === 0) {
		return { title: "Saved. No app wants this kind of event." };
	}
	const names = (status: Delivery["status"]) =>
		deliveries
			.filter((one) => one.status === status)
			.map((one) => nameOf(one.app_id));
	const got = names("delivered");
	const title = got.length > 0 ? [`${and(got)} got it.`] : [];
	const more: string[] = [];
	for (const status of ["waiting", "needs_you", "removed"] as const) {
		for (const delivery of deliveries.filter((d) => d.status === status)) {
			const tries = event.attempts.filter(
				(one) => one.app_id === delivery.app_id && one.finished_at,
			);
			const last = tries.at(-1);
			const name = nameOf(delivery.app_id);
			const app = apps.find((one) => one.id === delivery.app_id);
			const tried = last
				? `${name}: ${count(tries.length, "try", "tries")}, ${failure(last)}.`
				: "";
			if (status === "removed") {
				title.push(`${name} didn't get it before you removed it.`);
			} else if (status === "needs_you") {
				title.push(`${name} didn't get it, and we stopped trying.`);
				more.push(tried);
			} else if (app && isDown(app)) {
				title.push(`${name} is down.`);
				more.push(
					tried,
					`This event sends by itself once ${name} works again.`,
				);
			} else if (last) {
				title.push(`${name} doesn't have it yet.`);
				more.push(tried, "We try again by ourselves.");
			} else {
				title.push(`It is on its way to ${name}.`);
			}
		}
	}
	return {
		title: title.join(" "),
		more: more.filter(Boolean).join(" ") || undefined,
	};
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

const Facts = memo(function Facts({ event }: { event: Event }) {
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
		<dl className="divide-line border-line divide-y self-start border-y">
			{facts.map(([name, value]) => (
				<div key={name} className="grid grid-cols-[6.5rem_1fr] gap-x-4 py-2.5">
					<dt className="text-soft">{name}</dt>
					<dd dir="auto" className="min-w-0 break-words">
						{value}
					</dd>
				</div>
			))}
		</dl>
	);
});

/** With more tries than this, the ones in the middle say nothing new. */
const MOST_TRIES = 6;

/** What happened to the event at one app, from saved to the next try. */
function History(props: {
	event: Event;
	delivery: Delivery;
	/** Not there once it was removed. */
	app: App | undefined;
	now: number;
}) {
	const { event, delivery, app, now } = props;
	const [all, setAll] = useState(false);
	const down = Boolean(app && isDown(app));
	const tries = event.attempts
		.filter((one) => one.app_id === delivery.app_id)
		.map(
			(one): Moment => ({
				key: `${one.number}-${one.started_at}`,
				at: one.started_at,
				fill: gotIt(one) ? "delivered" : one.finished_at ? "failed" : "waiting",
				isDown: down,
				title: one.finished_at
					? outcome(one, one.finished_at)
					: now - one.started_at < 60_000
						? "Waiting for its answer…"
						: "We stopped before it answered, so we try again",
				children: (
					<>
						{one.replay_id && (
							<p className="text-soft text-sm">You sent it again</p>
						)}
						{one.reply && (
							<p className="font-mono text-sm break-all">{one.reply}</p>
						)}
					</>
				),
			}),
		);
	const isLong = tries.length > MOST_TRIES;
	const saved: Moment = {
		key: "saved",
		at: event.received_at,
		fill: "waiting",
		title: "Saved",
	};
	const next = whatIsNext(delivery, app, now);
	const end: Moment[] = next
		? [{ key: "next", fill: "unsent", title: next }]
		: [];
	const hidden: Moment = {
		key: "hidden",
		fill: "failed",
		title: `${count(tries.length - 4, "more try", "more tries")}`,
	};
	return (
		<div className="panel space-y-4 p-5 sm:p-7">
			<Timeline
				exact
				moments={
					isLong && !all
						? [saved, ...tries.slice(0, 2), hidden, ...tries.slice(-2), ...end]
						: [saved, ...tries, ...end]
				}
			/>
			{isLong && (
				<Button aria-expanded={all} onClick={() => setAll(!all)}>
					{all ? "Show less" : `Show all ${tries.length} tries`}
				</Button>
			)}
			{delivery.status === "needs_you" && (
				<p>
					We kept trying for{" "}
					{duration((delivery.stopped_at ?? now) - delivery.created_at)} and
					stopped. Fix the app, then send it again.
				</p>
			)}
		</div>
	);
}

const gotIt = ({ http_status }: Try) =>
	http_status !== null && http_status >= 200 && http_status < 300;

function whatIsNext(delivery: Delivery, app: App | undefined, now: number) {
	if (delivery.status === "removed") {
		return "You removed this app, so we stopped sending to it.";
	}
	if (delivery.status !== "waiting") return null;
	if (app?.paused_at) {
		return "Nothing to do: it is sent as soon as this app works again.";
	}
	const wait = delivery.due_at - now;
	return wait > 0 ? `Next try in ${duration(wait)}.` : "About to be sent.";
}

/** A very long one would push everything else away and slow the page down. */
const SHOWN = 1500;

const Content = memo(function Content({ event }: { event: Event }) {
	const [whole, setWhole] = useState(false);
	const text = readable(event.body);
	return (
		<Section title="What arrived">
			<div className="flex flex-wrap items-center gap-3">
				<Copy text={event.body} label="Copy the event" />
				<span className="text-soft text-sm">
					{size(new TextEncoder().encode(event.body).length)}
				</span>
			</div>
			<pre className="panel max-h-[70vh] overflow-auto p-5 text-sm break-words whitespace-pre-wrap">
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
});

function readable(body: string) {
	try {
		return JSON.stringify(JSON.parse(body), null, 2);
	} catch {
		return body;
	}
}
