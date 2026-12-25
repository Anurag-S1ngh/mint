import { Link } from "@tanstack/react-router";

import { kind, money, time } from "@/lib/format";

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

/** One event in a list: who and how much first, then what we did with it. */
export function EventLine({ event, status }: { event: Event; status: string }) {
	const amount = money(event.amount, event.currency);
	return (
		<div className="min-w-0 flex-1 py-2">
			<Link
				to="/events/$id"
				params={{ id: event.id }}
				className="flex min-h-8 items-baseline justify-between gap-4 hover:underline"
			>
				<span className="line-clamp-2 min-w-0 break-words" dir="auto">
					{who(event)}
				</span>
				{amount && <span className="shrink-0 tabular-nums">{amount}</span>}
			</Link>
			<p className="text-sm break-words text-neutral-600">
				{[
					kind(event.type),
					event.order_number,
					event.name && event.email,
					time(event.received_at),
					event.test && "Test",
				]
					.filter(Boolean)
					.join(" · ")}
			</p>
			<p className="text-sm">{status}</p>
		</div>
	);
}
