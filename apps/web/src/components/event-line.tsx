import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { clock, kind, money, otherDay, time } from "@/lib/format";
import type { client } from "@/lib/orpc";
import { type Pill, Pills } from "./pills";

export type EventRow = Awaited<ReturnType<typeof client.events>>[number];

type Event = {
	id: string;
	received_at: number;
	type: string | null;
	name: string | null;
	email: string | null;
	order_number: string | null;
	amount: number | null;
	currency: string | null;
	test: number;
};

export const who = (event: Pick<Event, "name" | "email">) =>
	event.name || event.email || "No customer in this event";

/**
 * The link of a row, over all of the row: the nearest parent that is `relative`.
 * It is still a link, so it also opens in a new tab.
 */
const LINK =
	"hover:text-blue -my-1 flex items-center py-1 font-medium after:absolute after:inset-0 hover:underline";

/** The columns of the list of all events, once there is room for them. */
const COLUMNS =
	"hidden min-w-0 flex-1 grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.3fr)_6rem_6rem] items-baseline gap-x-5 @4xl:grid";

/**
 * Events in a cream card: columns with their names once there is room, and
 * lines on a phone.
 */
export function EventTable(props: {
	/** Room for a checkbox in front of each event. */
	hasCheckboxes?: boolean;
	children: ReactNode;
	/** The last row of the card. */
	after?: ReactNode;
}) {
	return (
		<div className="panel @container overflow-hidden">
			{/* For the eye: each row says it all by itself. */}
			<div
				aria-hidden="true"
				className={`border-line text-soft hidden border-b pr-6 text-sm @4xl:block ${props.hasCheckboxes ? "pl-15" : "pl-6"}`}
			>
				<div className={`${COLUMNS} py-3`}>
					<p>Customer</p>
					<p>Type</p>
					<p>Status</p>
					<p>Time</p>
					<p className="text-right">Amount</p>
				</div>
			</div>
			<ul className="divide-line divide-y">{props.children}</ul>
			{props.after && (
				<div className="border-line border-t px-4 py-1.5 sm:px-6">
					{props.after}
				</div>
			)}
		</div>
	);
}

/** One event in that card. Its parent is `relative`, for the link. */
export function EventCells(props: {
	event: Event;
	pills: Pill[];
	/** Also say which day it was, where nothing around it does. */
	hasDay?: boolean;
}) {
	const { event, hasDay } = props;
	const at = event.received_at;
	const status = <Pills pills={props.pills} />;
	return (
		<>
			<EventColumns {...{ event, status }} day={hasDay ? otherDay(at) : null} />
			<div className="flex min-w-0 flex-1 @4xl:hidden">
				<EventLine
					{...{ event, status }}
					when={hasDay ? time(at) : clock(at)}
				/>
			</div>
		</>
	);
}

function EventColumns(props: {
	event: Event;
	status: ReactNode;
	day: string | null;
}) {
	const { event } = props;
	return (
		<div className={`${COLUMNS} py-3.5`}>
			<div>
				<Link to="/events/$id" params={{ id: event.id }} className={LINK}>
					<span className="line-clamp-2 min-w-0 break-words" dir="auto">
						{who(event)}
					</span>
				</Link>
				{event.name && event.email && (
					<p className="text-soft mt-0.5 truncate text-sm">{event.email}</p>
				)}
			</div>
			<div>
				<p className="break-words">
					{kind(event.type)}
					{event.test === 1 && " · Test"}
				</p>
				<p className="text-soft mt-0.5 text-sm break-words">
					{event.order_number}
				</p>
			</div>
			<div>{props.status}</div>
			<div className="text-soft whitespace-nowrap">
				<p className="font-figures">{clock(event.received_at)}</p>
				{props.day && <p className="mt-0.5 text-sm">{props.day}</p>}
			</div>
			<p className="font-figures text-right font-medium">
				{money(event.amount, event.currency)}
			</p>
		</div>
	);
}

/**
 * One event in a list: who and how much first, then what we did with it. In a
 * wide list these are columns. Its parent is `relative`, for the link.
 */
export function EventLine({
	event,
	status,
	when = time(event.received_at),
}: {
	event: Event;
	status: ReactNode;
	when?: string;
}) {
	return (
		<div className="@container min-w-0 flex-1 py-3.5">
			<div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1 @3xl:grid-cols-[minmax(0,1fr)_20rem_6rem]">
				<Link
					to="/events/$id"
					params={{ id: event.id }}
					className={`min-h-8 ${LINK}`}
				>
					<span className="line-clamp-2 min-w-0 break-words" dir="auto">
						{who(event)}
					</span>
				</Link>
				<p className="font-figures text-right font-medium @3xl:col-start-3">
					{money(event.amount, event.currency)}
				</p>
				<p className="text-soft col-span-2 text-sm break-words @3xl:col-span-1">
					{[
						kind(event.type),
						event.order_number,
						// Never "05:00:57" on one line and "AM" on the next.
						when.replaceAll(" ", "\u00a0"),
						event.test && "Test",
					]
						.filter(Boolean)
						.join(" · ")}
					{event.name && event.email && (
						<span className="mt-1 block truncate @md:mt-0 @md:inline">
							<span className="hidden @md:inline"> · </span>
							{event.email}
						</span>
					)}
				</p>
				<div className="col-span-2 text-sm break-words @3xl:col-span-1 @3xl:col-start-2 @3xl:row-span-2 @3xl:row-start-1 @3xl:self-center">
					{status}
				</div>
			</div>
		</div>
	);
}
