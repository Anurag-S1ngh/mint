import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { kind, money, time } from "@/lib/format";
import type { client } from "@/lib/orpc";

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

/** The columns of the list of all events, once there is room for them. */
const COLUMNS =
	"hidden min-w-0 flex-1 grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.3fr)_6rem_6rem] items-baseline gap-x-5 @4xl:grid";

/** What the columns are, for the eye: each row says it all by itself. */
export function EventHead() {
	return (
		<div
			aria-hidden="true"
			className="border-line text-soft hidden border-b pr-6 pl-15 text-sm @4xl:block"
		>
			<div className={`${COLUMNS} py-3`}>
				<p>Customer</p>
				<p>Type</p>
				<p>Status</p>
				<p>Time</p>
				<p className="text-right">Amount</p>
			</div>
		</div>
	);
}

/** One event under those columns. */
export function EventColumns(props: {
	event: Event;
	status: string;
	when: string;
	mark: ReactNode;
}) {
	const { event } = props;
	return (
		<div className={`${COLUMNS} py-3.5`}>
			<div>
				<Link
					to="/events/$id"
					params={{ id: event.id }}
					className="hover:text-blue -my-1 flex items-center py-1 font-medium hover:underline"
				>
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
			<div className="flex items-baseline gap-2">
				<span className="relative top-[3px] flex">{props.mark}</span>
				<p className="min-w-0 break-words">
					{props.status.split(" · ").map((part) => (
						<span key={part} className="block">
							{part}
						</span>
					))}
				</p>
			</div>
			<p className="text-soft whitespace-nowrap tabular-nums">{props.when}</p>
			<p className="text-right font-medium tabular-nums">
				{money(event.amount, event.currency)}
			</p>
		</div>
	);
}

/**
 * One event in a list: who and how much first, then what we did with it. In a
 * wide list these are columns.
 */
export function EventLine({
	event,
	status,
	when = time(event.received_at),
	mark,
}: {
	event: Event;
	status: string;
	when?: string;
	/** Its bar, where the list has no other. */
	mark?: ReactNode;
}) {
	return (
		<div className="@container min-w-0 flex-1 py-3.5">
			<div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1 @3xl:grid-cols-[minmax(0,1fr)_20rem_6rem]">
				<Link
					to="/events/$id"
					params={{ id: event.id }}
					className="hover:text-blue -my-1 flex min-h-8 items-center py-1 font-medium hover:underline"
				>
					<span className="line-clamp-2 min-w-0 break-words" dir="auto">
						{who(event)}
					</span>
				</Link>
				<p className="text-right font-medium tabular-nums @3xl:col-start-3">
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
				<p className="col-span-2 flex items-baseline gap-2 text-sm @3xl:col-span-1 @3xl:col-start-2 @3xl:row-span-2 @3xl:row-start-1 @3xl:self-center">
					{mark && <span className="relative top-[3px] flex">{mark}</span>}
					<span className="min-w-0 break-words">
						{/* A new line starts between two apps, not inside one. */}
						{status.split(" · ").map((part, index) => (
							<span key={part}>
								{index > 0 && " · "}
								<span className="inline-block max-w-full align-top">
									{part}
								</span>
							</span>
						))}
					</span>
				</p>
			</div>
		</div>
	);
}
