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
}: {
	event: Event;
	status: string;
	when?: string;
	/** Its block, where the list has no other. */
	mark?: ReactNode;
}) {
	return (
		<div className="@container min-w-0 flex-1 py-2">
			<div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 @3xl:grid-cols-[minmax(0,1fr)_19.5rem_6rem]">
				<Link
					to="/events/$id"
					params={{ id: event.id }}
					className="hover:text-blue flex min-h-8 items-center font-medium hover:underline"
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
						event.name && event.email,
						when,
						event.test && "Test",
					]
						.filter(Boolean)
						.join(" · ")}
				</p>
				<p className="col-span-2 flex items-baseline gap-2 text-sm @3xl:col-span-1 @3xl:col-start-2 @3xl:row-span-2 @3xl:row-start-1 @3xl:self-center">
					{mark}
					<span className="min-w-0 break-words">{status}</span>
				</p>
			</div>
		</div>
	);
}
