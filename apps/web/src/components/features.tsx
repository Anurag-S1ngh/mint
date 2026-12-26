import { NORMAL } from "@mint/senders/timing";
import { Check, Search } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { count, duration, money, time } from "@/lib/format";
import { useSeen } from "@/lib/motion";
import { EVENTS, OUTAGE, ROWS } from "@/lib/recorded";
import { Heading } from "./basics";
import { Phone } from "./phone";

/** One thing Mint does, next to a picture of it. */
export function Feature(props: {
	id?: string;
	name: string;
	title: string;
	text: string;
	points: string[];
	/** The picture goes on the left on a wide screen. */
	isFlipped?: boolean;
	children: ReactNode;
}) {
	const seen = useSeen<HTMLDivElement>();
	return (
		<section id={props.id} className="mx-auto max-w-6xl px-5">
			<div
				{...seen}
				className="border-line grid items-center gap-10 border-t py-16 in-[.bg-cream-light+section]:border-t-0 md:grid-cols-2 md:gap-16 md:py-24 lg:gap-28"
			>
				<div className={props.isFlipped ? "md:order-last" : ""}>
					<p className="text-blue mb-3 font-semibold">{props.name}</p>
					<Heading>{props.title}</Heading>
					<p className="text-soft mt-5 max-w-md text-base leading-relaxed text-pretty">
						{props.text}
					</p>
					<ul className="mt-7 space-y-3">
						{props.points.map((point) => (
							<li key={point} className="flex items-start gap-3 font-medium">
								<Check
									aria-hidden="true"
									strokeWidth={2.5}
									className="text-blue mt-0.5 size-[1.15rem] shrink-0"
								/>
								{point}
							</li>
						))}
					</ul>
				</div>
				<div
					aria-hidden="true"
					className="bg-cream-light @container flex aspect-square min-w-0 justify-center overflow-hidden rounded-[20px]"
				>
					{props.children}
				</div>
			</div>
		</section>
	);
}

export function Features() {
	return (
		<>
			<Feature
				name="Retries"
				title="Quick at first, patient after that"
				text="The first retries come fast, in case it was only a hiccup. Then the waits grow, so an app in trouble gets room to recover."
				points={[
					`Keeps trying for ${duration(NORMAL.giveUpAfter)}`,
					"Sends the waiting events by itself",
					"Or try it now, with one button",
				]}
				isFlipped
			>
				<Waits />
			</Feature>
			<Feature
				id="alerts"
				name="Alerts"
				title="You hear from us when it matters"
				text={`Not for every failure. You get an alert when an app has been failing for ${duration(NORMAL.alertAfter)}, a reminder after ${duration(NORMAL.remindAfter)}, and a message when it works again.`}
				points={[
					"In Slack or Discord, and in Mint",
					"Says how many events are waiting",
					"Never includes your customers' details",
				]}
			>
				<Alerts />
			</Feature>
			<Feature
				name="Events"
				title="Find any order and send it again"
				text="Search by customer, email, order or event ID. Open an event to see every try and every reply."
				points={[
					"Filter by app, status and time",
					"Send one again, or hundreds",
					"See what would be sent before it goes",
				]}
				isFlipped
			>
				<Finder />
			</Feature>
		</>
	);
}

/** The wait before each retry. The steps are even, the times are not. */
function Waits() {
	const { retryAfter } = NORMAL;
	return (
		<div className="m-auto w-[80cqw]">
			<div className="flex h-[52cqw] items-end justify-between">
				{retryAfter.map((wait, index) => (
					<div
						key={wait}
						className="flex h-full w-[12cqw] flex-col items-center justify-end gap-[3cqw]"
					>
						<span
							className="pop bg-blue w-[1.6cqw] origin-bottom rounded-full"
							style={
								{
									height: `${((index + 1) / retryAfter.length) * 100}%`,
									"--delay": `${200 + index * 110}ms`,
								} as CSSProperties
							}
						/>
						<span className="text-ink text-[3.1cqw] font-medium whitespace-nowrap">
							{wait < 60_000 ? `${wait / 1000} s` : `${wait / 60_000} min`}
						</span>
					</div>
				))}
			</div>
			<p className="text-soft mt-[4cqw] text-center text-[3.1cqw]">
				The wait before each retry
			</p>
		</div>
	);
}

/** What the two messages about the recorded outage say. */
function Alerts() {
	const alertAt = OUTAGE.started_at + NORMAL.alertAfter;
	const waiting = EVENTS.filter(
		({ arrived, delivered }) =>
			OUTAGE.began + arrived < alertAt && OUTAGE.began + delivered > alertAt,
	).length;
	const messages = [
		{
			at: alertAt,
			text: `${OUTAGE.app} has been failing for ${duration(NORMAL.alertAfter)}. ${count(waiting, "event")} are saved and waiting. Its last answer was error 500. We keep trying, so you don't need to resend anything.`,
		},
		{
			at: OUTAGE.settled_at,
			text: `${OUTAGE.app} is back after ${duration(OUTAGE.recovered_at - OUTAGE.started_at)}. All ${OUTAGE.delivered} waiting events were delivered.`,
		},
	];
	return (
		<Phone title="Alerts" at={OUTAGE.settled_at}>
			{messages.map(({ at, text }, index) => (
				<div
					key={at}
					className="pop mt-[0.8em] rounded-[1.2em] bg-[#1f1f1e] p-[1.1em]"
					style={{ "--delay": `${300 + index * 500}ms` } as CSSProperties}
				>
					<p className="flex items-baseline justify-between">
						<span className="font-semibold">Mint</span>
						<span className="text-[0.85em] text-[#a3a19d]">{time(at)}</span>
					</p>
					<p className="mt-[0.3em] text-[#d6d4d0]">{text}</p>
				</div>
			))}
		</Phone>
	);
}

function Finder() {
	return (
		<Phone title="Events" at={OUTAGE.settled_at}>
			<p className="mt-[0.8em] flex items-center gap-[0.6em] rounded-full bg-[#1f1f1e] px-[1.1em] py-[0.7em] whitespace-nowrap text-[#a3a19d]">
				<Search strokeWidth={2.5} className="size-[1.1em] shrink-0" />
				Customer, email, order
			</p>
			<ul className="mt-[0.6em]">
				{ROWS.map((row, index) => (
					<li
						key={row.id}
						className="pop flex items-center gap-[0.8em] border-[#2a2a29] py-[0.85em] not-first:border-t"
						style={{ "--delay": `${300 + index * 120}ms` } as CSSProperties}
					>
						<span className="h-[2.4em] w-[0.3em] rounded-full bg-[#4d57ff]" />
						<span className="min-w-0 flex-1">
							<span className="flex justify-between gap-[0.6em] font-semibold">
								<span className="truncate">{row.name}</span>
								{money(row.amount, row.currency)}
							</span>
							<span className="block text-[0.9em] text-[#a3a19d]">
								{row.order_number}
							</span>
						</span>
					</li>
				))}
			</ul>
		</Phone>
	);
}
