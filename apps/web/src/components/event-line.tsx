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

/**
 * One event in a list: who and how much first, then what we did with it. In a
 * wide list these are columns.
 */
export function EventLine({
	event,
	status,
	when = time(event.received_at),
	mark,
	isLink = true,
}: {
	event: Event;
	status: string;
	when?: string;
	/** Its bar, where the list has no other. */
	mark?: ReactNode;
	/** Not in the recorded report: a visitor has no such event. */
	isLink?: boolean;
}) {
	const name = (
		<span className="line-clamp-2 min-w-0 break-words" dir="auto">
			{who(event)}
		</span>
	);
	return (
		<div className="@container min-w-0 flex-1 py-3.5">
			<div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1 @3xl:grid-cols-[minmax(0,1fr)_20rem_6rem]">
				{isLink ? (
					<Link
						to="/events/$id"
						params={{ id: event.id }}
						className="hover:text-blue -my-1 flex min-h-8 items-center py-1 font-medium hover:underline"
					>
						{name}
					</Link>
				) : (
					<p className="-my-1 flex min-h-8 items-center py-1 font-medium">
						{name}
					</p>
				)}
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
