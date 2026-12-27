import { Link } from "@tanstack/react-router";
import { Check, Package, ShoppingBag } from "lucide-react";
import type { ReactNode } from "react";

import { ago } from "@/lib/format";
import { cardState } from "@/lib/now";
import { type App, isDown, LATEST, useLatest } from "@/lib/overview";
import { Bars, Slots } from "./bars";
import type { EventRow } from "./event-line";

/** White, with one wide soft shadow. */
const CARD =
	"rounded-3xl bg-white p-5 shadow-[0_0.75rem_2.75rem_rgb(52_52_51/0.1)] sm:p-7";

/** The apps next to each other, or below each other on a phone. */
export function AppCards(props: { apps: App[]; now: number }) {
	const { apps, now } = props;
	if (apps.length === 0) {
		return (
			<div className={`${CARD} space-y-1`}>
				<p className="heading text-xl font-bold">No apps yet</p>
				<p className="text-soft">
					<Link to="/setup" className="link">
						Add one in the setup
					</Link>
					, and it shows here.
				</p>
			</div>
		);
	}
	return (
		<ul className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-[repeat(2,minmax(0,1fr))] md:gap-6">
			{apps.map((app) => (
				<li key={app.id} className="grid only:col-span-full">
					<AppCard app={app} now={now} />
				</li>
			))}
		</ul>
	);
}

/** An app: how it is doing, and its latest events. All of it is one link. */
function AppCard({ app, now }: { app: App; now: number }) {
	const events = useLatest();
	return (
		<article
			className={`${CARD} has-focus-visible:outline-blue @container relative flex flex-col gap-6 transition-[translate] duration-250 ease-out has-focus-visible:outline-2 has-focus-visible:outline-offset-2 motion-safe:hover:-translate-y-1`}
		>
			<div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3.5">
				<Mark name={app.name} />
				<h3
					dir="auto"
					className="heading self-end text-xl leading-7 font-bold break-words @[19rem]:text-2xl"
				>
					<Link
						to="/events"
						search={{ app: app.id }}
						className="line-clamp-3 outline-none after:absolute after:inset-0 after:rounded-3xl"
					>
						{app.name}
					</Link>
				</h3>
				<State app={app} />
				<p className="text-soft col-span-2 col-start-2 min-h-5 self-start text-sm">
					{events.data && lastEvent(app, events.data, now)}
				</p>
			</div>
			<div className="mt-auto flex min-h-12 items-center gap-x-2.5">
				{events.data && <Delivered app={app} events={events.data} />}
				{app.waiting > 0 && (
					<p className="text-down ml-auto font-medium whitespace-nowrap">
						{app.waiting.toLocaleString()} waiting
					</p>
				)}
			</div>
			{/* Over the link, for the tooltips. The bars go to the same page. */}
			<div className="relative">
				<Slots />
				<div className="absolute inset-0">
					{events.data && (
						<Bars
							app={app.id}
							events={events.data}
							isDown={isDown(app)}
							isCard
						/>
					)}
				</div>
			</div>
		</article>
	);
}

const theirs = (app: App, events: EventRow[]) =>
	events.flatMap((event) => {
		const delivery = event.deliveries.find((one) => one.app === app.id);
		return delivery ? [{ at: event.received_at, status: delivery.status }] : [];
	});

/** Nothing when its last event is older than those we have here. */
function lastEvent(app: App, events: EventRow[], now: number) {
	const [last] = theirs(app, events);
	if (last) return `Last event ${ago(now - last.at)}`;
	return events.length < LATEST ? "No events yet" : null;
}

function Delivered({ app, events }: { app: App; events: EventRow[] }) {
	const all = theirs(app, events);
	const isAll = events.length < LATEST;
	// It can have older ones, that we know nothing of here.
	if (all.length === 0 && !isAll) return null;
	const delivered = all.filter((one) => one.status === "delivered");
	return (
		<p className="flex items-center gap-x-2.5">
			<span className="text-night text-5xl leading-none font-semibold tracking-[-0.04em]">
				{delivered.length}
			</span>{" "}
			<span className="leading-5">
				delivered
				{!isAll && (
					<span className="text-soft block text-sm">
						of its latest {all.length}
					</span>
				)}
			</span>
		</p>
	);
}

const ICONS = new Map([
	["orders", ShoppingBag],
	["stock", Package],
]);

function Mark({ name }: { name: string }) {
	const Drawing = ICONS.get(name.toLowerCase());
	return (
		<span
			aria-hidden="true"
			className="bg-blue row-span-2 grid size-12 place-items-center self-start rounded-2xl text-xl font-semibold text-white"
		>
			{Drawing ? (
				<Drawing strokeWidth={2} className="size-6" />
			) : (
				[...name][0]?.toUpperCase()
			)}
		</span>
	);
}

const PILLS: Record<
	ReturnType<typeof cardState>,
	{ look: string; sign?: ReactNode }
> = {
	Working: {
		look: "bg-blue-light/40 text-blue-dark",
		sign: <Check strokeWidth={3} className="size-3.5" />,
	},
	Waiting: {
		look: "bg-down-light/60 text-night",
		sign: (
			<span className="border-failed/30 border-t-failed block size-3 animate-spin rounded-full border-2" />
		),
	},
	"Needs you": { look: "bg-failed text-night" },
};

function State({ app }: { app: App }) {
	const state = cardState(app);
	const { look, sign } = PILLS[state];
	return (
		<p
			className={`flex items-center gap-1.5 self-start rounded-full px-2.5 py-[3px] text-sm font-medium whitespace-nowrap ${look}`}
		>
			{sign && <span aria-hidden="true">{sign}</span>}
			{state}
		</p>
	);
}
