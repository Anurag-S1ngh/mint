import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { capital, clock, kind, money } from "@/lib/format";
import type { ShortStatus } from "@/lib/status";
import { fillFor } from "./bars";
import { type EventRow, LINK, who } from "./event-line";
import { look } from "./pills";

/** The columns of the list, once there is room for them. */
const COLUMNS =
	"hidden min-w-0 flex-1 grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_18.5rem_6rem_5.5rem] items-center gap-x-4 @4xl:grid";

/** The events of a day. The names of the columns stay in sight. */
export function EventList({ children }: { children: ReactNode }) {
	return (
		// Not `hidden`: then the names would have nothing to stick to.
		<div className="panel @container overflow-clip">
			{/* For the eye: each row says it all by itself. */}
			<div
				aria-hidden="true"
				className="border-line bg-cream text-soft sticky top-0 z-10 hidden border-b pr-6 pl-15 text-sm @4xl:block"
			>
				<div className={`${COLUMNS} py-2.5`}>
					<p>Customer</p>
					<p>Type</p>
					<p>Status</p>
					<p>Time</p>
					<p className="text-right">Amount</p>
				</div>
			</div>
			<ul className="divide-line divide-y">{children}</ul>
		</div>
	);
}

/** One event in that list. Its parent is `relative`, for the link. */
export function EventCells(props: {
	event: EventRow;
	status: ShortStatus[];
	downApps: ReadonlySet<string>;
}) {
	const { event, status, downApps } = props;
	const name = (
		<Link to="/events/$id" params={{ id: event.id }} className={LINK}>
			<span className="min-w-0 truncate" dir="auto">
				{who(event)}
			</span>
		</Link>
	);
	const amount = money(event.amount, event.currency);
	const at = clock(event.received_at);
	return (
		<>
			<div className={`${COLUMNS} min-h-14 py-1`}>
				<div>
					{name}
					{event.name && event.email && (
						<p className="text-soft truncate text-sm">{event.email}</p>
					)}
				</div>
				<div>
					<p className="truncate">
						{kind(event.type)}
						{event.test === 1 && " · Test"}
					</p>
					{event.order_number && (
						<p className="text-soft truncate text-sm">{event.order_number}</p>
					)}
				</div>
				<StatusPills {...{ status, downApps }} />
				<p className="text-soft font-figures whitespace-nowrap">{at}</p>
				<p className="font-figures text-right font-medium">{amount}</p>
			</div>
			<div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 py-2 @4xl:hidden">
				{name}
				<p className="font-figures text-right font-medium">{amount}</p>
				<StatusPills status={status.slice(0, 1)} downApps={downApps} />
				<p className="text-soft font-figures text-right text-sm whitespace-nowrap">
					{at}
				</p>
			</div>
		</>
	);
}

const MOST = 2;

/** On one line: the worst ones, and how many more there are. */
function StatusPills(props: {
	status: ShortStatus[];
	downApps: ReadonlySet<string>;
}) {
	const { status, downApps } = props;
	const more = status.length - MOST;
	return (
		<div className="flex min-w-0 gap-1.5 text-[0.8125rem] leading-5 font-medium">
			{status.slice(0, MOST).map(({ name, text, apps, status }) => (
				<p
					key={apps[0] ?? text}
					className={`flex rounded-full ${name && name.length > 10 ? "min-w-0" : "shrink-0"} px-2.5 py-0.5 whitespace-nowrap ${look(
						{
							fill: status ? fillFor(status) : "unsent",
							isDown: apps.some((app) => downApps.has(app)),
						},
					)}`}
				>
					{/* Only a long name is cut, never what became of the event. */}
					{name && <span className="truncate">{name}</span>}
					<span className="shrink-0 whitespace-pre">
						{name ? ` ${text}` : capital(text)}
					</span>
				</p>
			))}
			{more > 0 && (
				<p className="bg-cream-dark shrink-0 rounded-full px-2 py-0.5">
					+{more}
					<span className="sr-only"> more {more === 1 ? "app" : "apps"}</span>
				</p>
			)}
		</div>
	);
}

/** How many events there are at first, and how many more each time. */
export const STEP = 10;

type Place = { rows: number; top: number; openedAt: number };
const places = new Map<string, Place>();

/** How far someone was in the list, for when they open an event and go back. */
export function usePlace(entry: string) {
	const [place] = useState<Place>(
		() => places.get(entry) ?? { rows: STEP, top: 0, openedAt: Date.now() },
	);
	const [rows, setRows] = useState(place.rows);
	const isBack = useRef(place.top > 0);
	useEffect(() => {
		places.set(entry, place);
	}, [entry, place]);
	useEffect(() => {
		place.rows = rows;
	}, [place, rows]);
	useEffect(() => {
		const keep = () => {
			if (!isBack.current) place.top = window.scrollY;
		};
		window.addEventListener("scroll", keep, { passive: true });
		return () => window.removeEventListener("scroll", keep);
	}, [place]);
	return {
		rows,
		setRows,
		openedAt: place.openedAt,
		/** Once all rows are there again. */
		goBack: () => {
			if (!isBack.current) return;
			isBack.current = false;
			window.scrollTo({ top: place.top, behavior: "instant" });
		},
	};
}
