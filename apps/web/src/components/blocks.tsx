import { Link } from "@tanstack/react-router";

import { count } from "@/lib/format";
import { deliveryStatus } from "@/lib/status";
import { type EventRow, who } from "./event-line";

/** "unsent" is held, came twice, or goes to no app: nothing waits for it. */
export type Fill = "delivered" | "waiting" | "unsent";

export function look(fill: Fill, isDown: boolean) {
	if (fill === "delivered") return "border-blue bg-blue";
	if (fill === "unsent") return "border-soft/60 border-dashed";
	return isDown ? "border-down" : "border-blue";
}

/** An event as a whole: delivered once every app that wants it has it. */
export function fillOf(event: EventRow): Fill {
	const { deliveries, held, duplicate } = event;
	if (held || duplicate || deliveries.length === 0) return "unsent";
	if (deliveries.every((one) => one.status === "delivered")) return "delivered";
	return deliveries.some(
		(one) => one.status === "waiting" || one.status === "needs_you",
	)
		? "waiting"
		: "unsent";
}

type Block = { event: EventRow; fill: Fill; isDown: boolean; status: string };

/**
 * Events as blocks, oldest first. The same events are in lists below, so the
 * keyboard and screen readers skip these.
 */
export function Strip({ blocks }: { blocks: Block[] }) {
	return (
		<ol
			aria-hidden="true"
			className="grid grid-cols-10 gap-1.5 sm:grid-cols-[repeat(25,minmax(0,1fr))]"
		>
			{blocks.map(({ event, fill, isDown, status }) => (
				<li key={event.id} className="popping">
					<Link
						to="/events/$id"
						params={{ id: event.id }}
						tabIndex={-1}
						title={`${who(event)}: ${status}`}
						className={`block h-7 rounded-lg border-2 transition-colors duration-500 ${look(fill, isDown)} ${
							fill === "delivered"
								? "hover:border-blue-dark hover:bg-blue-dark"
								: isDown
									? "hover:bg-down/15"
									: "hover:bg-blue/15"
						}`}
					/>
				</li>
			))}
		</ol>
	);
}

/** The latest events of one app. */
export function Blocks(props: {
	app: string;
	events: EventRow[];
	isDown: boolean;
}) {
	const blocks = props.events
		.flatMap((event): Block[] => {
			const delivery = event.deliveries.find((one) => one.app === props.app);
			if (!delivery) return [];
			return [
				{
					event,
					fill: delivery.status === "delivered" ? "delivered" : "waiting",
					isDown: props.isDown,
					status: deliveryStatus(delivery),
				},
			];
		})
		.reverse();
	if (blocks.length === 0) return null;
	const filled = blocks.filter((one) => one.fill === "delivered");
	return (
		<div>
			<p className="sr-only">
				{filled.length} of the latest {count(blocks.length, "event")} delivered.
			</p>
			<Strip blocks={blocks} />
		</div>
	);
}

/** One small block, next to words that say the same. */
export function Mark({ fill, isDown }: { fill: Fill; isDown: boolean }) {
	return (
		<span
			aria-hidden="true"
			className={`inline-block h-3.5 w-5 shrink-0 rounded-[5px] border-2 ${look(fill, isDown)}`}
		/>
	);
}

/** Says what the blocks mean, next to where they are first seen. */
export function BlockKey(props: {
	isDown: boolean;
	/** Some of the outlined ones, which we stopped retrying. */
	needsYou?: boolean;
	/** Some still go out by themselves. */
	waiting?: boolean;
	hasUnsent?: boolean;
}) {
	const { needsYou = false, waiting = !needsYou } = props;
	return (
		<p className="text-soft flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
			<span>Each block is an event.</span>
			<span className="flex items-center gap-2">
				<Mark fill="delivered" isDown={false} />
				Delivered
			</span>
			<span className="flex items-center gap-2">
				<Mark fill="waiting" isDown={props.isDown} />
				{!needsYou ? "Waiting" : waiting ? "Waiting or needs you" : "Needs you"}
			</span>
			{props.hasUnsent && (
				<span className="flex items-center gap-2">
					<Mark fill="unsent" isDown={false} />
					Not sent on
				</span>
			)}
		</p>
	);
}
