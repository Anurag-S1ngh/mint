import { Link } from "@tanstack/react-router";
import { type CSSProperties, memo, useEffect, useMemo, useState } from "react";

import { capital, count } from "@/lib/format";
import { useReducedMotion } from "@/lib/motion";
import { orpc, queryClient } from "@/lib/orpc";
import { isAnyWaiting, LATEST } from "@/lib/overview";
import { deliveryStatus } from "@/lib/status";
import { follow, show, still } from "@/lib/wave";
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

/** The same in the card of an app, which is half as wide unless it is alone. */
const CARD_ROW =
	"grid grid-cols-[repeat(25,minmax(0,1fr))] gap-y-2 @3xl:grid-cols-[repeat(50,minmax(0,1fr))]";

const PLACES = Array.from({ length: LATEST }, (_, place) => place);

/** Where the next events of an app go. Its bars lie over them. */
export function Slots() {
	return (
		<div aria-hidden="true" className={CARD_ROW}>
			{PLACES.map((place) => (
				<span key={place} className="flex h-9 px-px sm:px-[1.5px]">
					<span className="bg-cream w-full rounded-[3px] sm:rounded-[3.5px] lg:rounded-[5px]" />
				</span>
			))}
		</div>
	);
}

/** One of a row. With `turn` it gets its new colour that many milliseconds later. */
export function Bar(props: { fill: Fill; isDown: boolean; turn?: number }) {
	const { fill, isDown, turn } = props;
	const turns = turn !== undefined;
	return (
		<span className="flex h-9 px-px sm:px-[1.5px]">
			<span
				className={`w-full rounded-[3px] group-hover:opacity-60 sm:rounded-[3.5px] lg:rounded-[5px] ${turns ? "turning" : "transition-opacity duration-200"} ${look(fill, isDown)}`}
				style={turns ? ({ "--turn": `${turn}ms` } as CSSProperties) : undefined}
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
	turn?: number;
	/** New in the row: after how many milliseconds it drops in. */
	enter?: number;
};

/** One of many, with a link and a tooltip each. Only a changed one is drawn again. */
const One = memo(function One(
	props: Event & { hint: ReturnType<typeof makeHint>; app?: string },
) {
	const { hint, app, id, name, status, fill, isDown, turn, enter } = props;
	const bar = <Bar fill={fill} isDown={isDown} turn={turn} />;
	const arriving = app ? "arriving origin-bottom" : "dropping";
	return (
		<li
			className={enter === undefined ? "popping origin-bottom" : arriving}
			style={
				enter === undefined
					? undefined
					: ({ "--delay": `${enter}ms` } as CSSProperties)
			}
		>
			<Hinted
				hint={hint}
				text={{ name, status: capital(status) }}
				render={
					app ? (
						<Link to="/events" search={{ app }} tabIndex={-1} className="block">
							{bar}
						</Link>
					) : (
						<Link
							to="/events/$id"
							params={{ id }}
							tabIndex={-1}
							className="group block"
						>
							{bar}
						</Link>
					)
				}
			/>
		</li>
	);
});

/**
 * Events as thin bars, oldest first. The same events are in lists below, so the
 * keyboard and screen readers skip these. With `app` they are in its card, and
 * open all of its events like the rest of the card.
 */
export function Strip({ bars, app }: { bars: Event[]; app?: string }) {
	const [hint] = useState(makeHint);
	return (
		<div aria-hidden="true">
			<ol className={app ? CARD_ROW : ROW}>
				{bars.map((bar) => (
					<One key={bar.id} hint={hint} app={app} {...bar} />
				))}
			</ol>
			<Hint hint={hint} />
		</div>
	);
}

/** The app is back: how long until we look again, and how often at the most. */
const LOOK_AFTER = 600;
const LOOKS = 2;

/** The bars, but new ones and those of an app that is down or back go one by one. */
function useWave(bars: Event[]) {
	const isReduced = useReducedMotion();
	const [wave, setWave] = useState(() => still(bars));
	const next = follow(wave, bars, !isReduced);
	if (next !== wave) setWave(next);
	const { isHeld } = next;
	useEffect(() => {
		if (!isHeld) return;
		let isGone = false;
		(async () => {
			for (let look = 0; look < LOOKS; look++) {
				await new Promise((done) => setTimeout(done, LOOK_AFTER));
				if (isGone) return;
				await Promise.all([
					queryClient.invalidateQueries({ queryKey: orpc.events.key() }),
					queryClient.invalidateQueries({ queryKey: orpc.overview.key() }),
					queryClient.invalidateQueries({ queryKey: orpc.outages.key() }),
				]);
				const latest = queryClient.getQueryData(
					orpc.events.queryKey({ input: {} }),
				);
				if (!isAnyWaiting(latest)) break;
			}
			// The answer reaches the bars a moment after it is here.
			await new Promise((done) => setTimeout(done, 50));
			if (!isGone) setWave(show);
		})();
		return () => {
			isGone = true;
		};
	}, [isHeld]);
	return next.shown.map((bar) => ({
		...bar,
		turn: next.turns.get(bar.id),
		enter: next.enters.get(bar.id),
	}));
}

/** The latest events of one app. */
export const Bars = memo(function Bars(props: {
	app: string;
	events: EventRow[];
	isDown: boolean;
	/** In the card of the app, which has the numbers itself. */
	isCard?: boolean;
}) {
	const { app, events, isDown, isCard } = props;
	const latest = useMemo(
		() =>
			events
				.flatMap((event): Event[] => {
					const delivery = event.deliveries.find((one) => one.app === app);
					if (!delivery) return [];
					return [
						{
							id: event.id,
							name: who(event),
							status: deliveryStatus(delivery),
							fill: fillFor(delivery.status),
							isDown,
						},
					];
				})
				.reverse(),
		[app, events, isDown],
	);
	const bars = useWave(latest);
	if (isCard) return <Strip bars={bars} app={app} />;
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
function Mark(props: { fill: Fill; isDown: boolean; isSmall?: boolean }) {
	const { fill, isDown, isSmall } = props;
	return (
		<span
			aria-hidden="true"
			className={`flex shrink-0 ${isSmall ? "h-3 w-1.5" : "h-4 w-2"}`}
		>
			<span
				className={`w-full ${isSmall ? "rounded-[2px]" : "rounded-[3px]"} ${look(fill, isDown)}`}
			/>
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
	/** Quiet, below the bars. */
	isSmall?: boolean;
}) {
	const { needsYou = false, waiting = !needsYou, isSmall } = props;
	const parts: [fill: Fill, text: string, isShown: boolean][] = [
		["delivered", "Delivered", true],
		["waiting", "Waiting", waiting || !needsYou],
		["failed", "Needs you", needsYou],
		["unsent", "Not sent on", props.hasUnsent ?? false],
	];
	return (
		<p
			className={`text-soft flex flex-wrap items-center gap-y-1 ${isSmall ? "gap-x-4 text-xs" : "gap-x-5 text-sm"}`}
		>
			<span>Each bar is an event.</span>
			{/* The small one goes to the next line as a whole. */}
			<span className={isSmall ? "flex gap-x-4" : "contents"}>
				{parts.map(
					([fill, text, isShown]) =>
						isShown && (
							<span
								key={fill}
								className={`flex items-center ${isSmall ? "gap-1.5" : "gap-2"}`}
							>
								<Mark
									fill={fill}
									isDown={fill === "waiting" && props.isDown}
									isSmall={isSmall}
								/>
								{text}
							</span>
						),
				)}
			</span>
		</p>
	);
}
