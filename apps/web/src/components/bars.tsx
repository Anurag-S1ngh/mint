import { Link } from "@tanstack/react-router";
import { memo, useState } from "react";

import { capital, count } from "@/lib/format";
import { deliveryStatus } from "@/lib/status";
import { type EventRow, who } from "./event-line";
import { Hint, Hinted, makeHint } from "./hint";

/**
 * "unsent" is held, came twice, or goes to no app: nothing waits for it.
 * "failed" is a try, or an event we stopped retrying.
 */
export type Fill = "delivered" | "waiting" | "failed" | "unsent";

/** Full blue once delivered, light while it waits. */
export function look(fill: Fill, isDown: boolean) {
	if (fill === "delivered") return "h-full bg-blue";
	if (fill === "unsent") return "h-full bg-soft/35";
	if (fill === "failed") return "h-full bg-failed";
	return `h-full ${isDown ? "bg-down-light" : "bg-blue-light"}`;
}

/** An event as a whole: delivered once every app that wants it has it. */
export function fillOf(event: EventRow): Fill {
	const { deliveries, held, duplicate } = event;
	if (held || duplicate || deliveries.length === 0) return "unsent";
	if (deliveries.every((one) => one.status === "delivered")) return "delivered";
	const some = (status: string) =>
		deliveries.some((one) => one.status === status);
	if (some("needs_you")) return "failed";
	return some("waiting") ? "waiting" : "unsent";
}

/** An event at one app. */
export function fillFor(
	status: EventRow["deliveries"][number]["status"],
): Fill {
	if (status === "needs_you") return "failed";
	return status === "removed" ? "unsent" : status;
}

/** 50 to a row, or 25 on a phone, where they would be too thin to tell apart. */
export const ROW =
	"grid grid-cols-[repeat(25,minmax(0,1fr))] gap-y-2 sm:grid-cols-[repeat(50,minmax(0,1fr))]";

/** One of a row. */
export function Bar({ fill, isDown }: { fill: Fill; isDown: boolean }) {
	return (
		<span className="flex h-9 px-px sm:px-[1.5px]">
			<span
				className={`w-full rounded-[3px] transition-opacity duration-200 group-hover:opacity-60 sm:rounded-[3.5px] lg:rounded-[5px] ${look(fill, isDown)}`}
			/>
		</span>
	);
}

type Event = {
	id: string;
	name: string;
	status: string;
	fill: Fill;
	isDown: boolean;
};

/** One of many, with a link and a tooltip each. Only a changed one is drawn again. */
const One = memo(function One(
	props: Event & { hint: ReturnType<typeof makeHint> },
) {
	const { hint, id, name, status, fill, isDown } = props;
	return (
		<li className="popping origin-bottom">
			<Hinted
				hint={hint}
				text={{ name, status: capital(status) }}
				render={
					<Link
						to="/events/$id"
						params={{ id }}
						tabIndex={-1}
						className="group block"
					>
						<Bar fill={fill} isDown={isDown} />
					</Link>
				}
			/>
		</li>
	);
});

/**
 * Events as thin bars, oldest first. The same events are in lists below, so the
 * keyboard and screen readers skip these.
 */
export function Strip({ bars }: { bars: Event[] }) {
	const [hint] = useState(makeHint);
	return (
		<div aria-hidden="true">
			<ol className={ROW}>
				{bars.map(({ id, name, status, fill, isDown }) => (
					<One key={id} {...{ hint, id, name, status, fill, isDown }} />
				))}
			</ol>
			<Hint hint={hint} />
		</div>
	);
}

/** The latest events of one app. */
export const Bars = memo(function Bars(props: {
	app: string;
	events: EventRow[];
	isDown: boolean;
}) {
	const bars = props.events
		.flatMap((event): Event[] => {
			const delivery = event.deliveries.find((one) => one.app === props.app);
			if (!delivery) return [];
			return [
				{
					id: event.id,
					name: who(event),
					status: deliveryStatus(delivery),
					fill: fillFor(delivery.status),
					isDown: props.isDown,
				},
			];
		})
		.reverse();
	if (bars.length === 0) return null;
	const delivered = bars.filter((one) => one.fill === "delivered");
	return (
		<div>
			<p className="sr-only">
				{delivered.length} of the latest {count(bars.length, "event")}{" "}
				delivered.
			</p>
			<Strip bars={bars} />
		</div>
	);
});

/** One small bar, next to words that say the same. */
export function Mark({ fill, isDown }: { fill: Fill; isDown: boolean }) {
	return (
		<span aria-hidden="true" className="flex h-4 w-2 shrink-0">
			<span className={`w-full rounded-[3px] ${look(fill, isDown)}`} />
		</span>
	);
}

/** A moment, or how one event ended. `className` gives it its size. */
export function Dot(props: {
	fill: Fill;
	isDown?: boolean;
	className: string;
}) {
	const { fill, isDown = false, className } = props;
	return (
		<span aria-hidden="true" className={`shrink-0 ${className}`}>
			<span className={`block rounded-full ${look(fill, isDown)}`} />
		</span>
	);
}

/** Says what the bars mean, next to where they are first seen. */
export function BarKey(props: {
	isDown: boolean;
	/** There are some we stopped retrying. */
	needsYou?: boolean;
	/** Some still go out by themselves. */
	waiting?: boolean;
	hasUnsent?: boolean;
}) {
	const { needsYou = false, waiting = !needsYou } = props;
	return (
		<p className="text-soft flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
			<span>Each bar is an event.</span>
			<span className="flex items-center gap-2">
				<Mark fill="delivered" isDown={false} />
				Delivered
			</span>
			{(waiting || !needsYou) && (
				<span className="flex items-center gap-2">
					<Mark fill="waiting" isDown={props.isDown} />
					Waiting
				</span>
			)}
			{needsYou && (
				<span className="flex items-center gap-2">
					<Mark fill="failed" isDown={false} />
					Needs you
				</span>
			)}
			{props.hasUnsent && (
				<span className="flex items-center gap-2">
					<Mark fill="unsent" isDown={false} />
					Not sent on
				</span>
			)}
		</p>
	);
}
