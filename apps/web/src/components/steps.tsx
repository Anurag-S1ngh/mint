import type { CSSProperties, ReactNode } from "react";

import { clock, count, duration, money } from "@/lib/format";
import { EVENTS, OUTAGE, ROWS, TRIES } from "@/lib/recorded";
import { type Fill, look } from "./bars";
import { Heading } from "./basics";
import { Carousel } from "./carousel";
import { Panel, Phone, PhoneBars } from "./phone";

const { app, events } = OUTAGE;
const LASTED = duration(OUTAGE.recovered_at - OUTAGE.started_at);

/** The first event that had to wait, so also the one that was tried most. */
const FIRST = EVENTS.find((event) => event.delivered - event.arrived > 60_000);

/** One outage in three phones: 20 events wait, one gets through, all arrive. */
export function Steps() {
	return (
		<section id="how" className="mx-auto max-w-6xl px-5 py-24 md:py-36">
			<div className="flex justify-center text-center">
				<Heading isWide>Mint keeps trying until your app has it</Heading>
			</div>
			<div className="mt-10 md:mt-12">
				<Carousel
					slides={[
						{
							name: "Saved",
							text: "Mint saves every webhook before it sends it on.",
							phone: <Saved />,
						},
						{
							name: "Retried",
							text: `This event took ${count(TRIES.count, "try", "tries")} over ${duration(TRIES.took)}, until ${app} had it.`,
							phone: <Retried />,
						},
						{
							name: "Delivered",
							text: "The waiting events send by themselves as soon as it works again.",
							phone: <Delivered />,
						},
					]}
				/>
			</div>
		</section>
	);
}

function Saved() {
	return (
		<Phone
			at={OUTAGE.recovered_at}
			title={`${app} is down. ${count(events, "event")} are saved and waiting.`}
		>
			<Panel>
				<p className="heading text-[1.3em]">{app}</p>
				<p className="text-down mt-[0.2em] font-medium">Down for {LASTED}.</p>
				<div className="relative mt-[1.1em]">
					{/* Faint until they arrive, so there is never a gap. */}
					<div className="opacity-30">
						<PhoneBars fill="waiting" isDown />
					</div>
					{/* One after the other, as they arrive. */}
					<div
						className="sweep absolute inset-0"
						style={
							{
								"--time": "1800ms",
								"--ease": `steps(${events})`,
							} as CSSProperties
						}
					>
						<PhoneBars fill="waiting" isDown />
					</div>
				</div>
				<p className="mt-[1.1em]">
					Nothing is lost. The waiting events send by themselves as soon as it
					works again.
				</p>
			</Panel>
			<Latest status="Waiting" />
		</Phone>
	);
}

function Retried() {
	const saved = OUTAGE.began + (FIRST?.arrived ?? 0);
	const gotIt = OUTAGE.began + (FIRST?.delivered ?? 0);
	return (
		<Phone at={OUTAGE.settled_at} title={`${app} is back.`}>
			<p className="text-soft mt-[0.5em]">
				One of the {count(events, "event")} that waited.
			</p>
			<Panel>
				<ol>
					<Moment index={0} fill="waiting" title="Saved">
						{clock(saved)}
					</Moment>
					<Moment index={1} fill="failed" title="Failed: 500">
						{clock(OUTAGE.started_at)}
					</Moment>
					{/* Without the first try and the one that got through. */}
					<Moment index={2} fill="failed" title="Tried again">
						{count(TRIES.count - 2, "more time")}, still 500
					</Moment>
					<Moment index={3} fill="delivered" title="Got it: 200">
						{clock(gotIt)}
					</Moment>
				</ol>
			</Panel>
		</Phone>
	);
}

/** One line of an event's history, as on its page. */
function Moment(props: {
	index: number;
	fill: Fill;
	title: string;
	children: ReactNode;
}) {
	return (
		<li
			className={`group relative flex gap-[1em] pb-[1.3em] last:pb-0 ${props.index > 0 ? "step-in" : ""}`}
			style={{ "--delay": `${props.index * 600 - 200}ms` } as CSSProperties}
		>
			<span className="bg-cream-dark absolute top-[1.7em] bottom-0 left-[0.2em] w-[0.13em] group-last:hidden" />
			<span className="mt-[0.2em] h-[1.07em] w-[0.53em] shrink-0">
				<span className={`block rounded-[0.2em] ${look(props.fill, false)}`} />
			</span>
			<span>
				<span className="block font-medium">{props.title}</span>
				<span className="text-soft mt-[0.2em] block text-[0.93em]">
					{props.children}
				</span>
			</span>
		</li>
	);
}

function Delivered() {
	return (
		<Phone at={OUTAGE.settled_at} title="Nothing needs you.">
			<Panel>
				<p className="heading text-[1.3em]">{app}</p>
				<p className="text-soft mt-[0.2em]">
					Working. It has everything we sent it.
				</p>
				<div className="relative mt-[1.1em]">
					<PhoneBars fill="waiting" isDown={false} />
					<div
						className="sweep absolute inset-0"
						style={{ "--time": "1800ms" } as CSSProperties}
					>
						<PhoneBars fill="delivered" isDown={false} />
					</div>
				</div>
				<p className="mt-[1.1em]">
					{app} was down for {LASTED}. {OUTAGE.delivered} of{" "}
					{count(events, "event")} delivered.
				</p>
			</Panel>
			<Latest status="Delivered" />
		</Phone>
	);
}

/** Some of the 20, from the same outage. */
function Latest({ status }: { status: string }) {
	return (
		<>
			<p className="heading mt-[1.5em] text-[1.3em]">Latest events</p>
			<ul className="divide-line divide-y">
				{ROWS.map((row) => (
					<li key={row.id} className="py-[0.8em]">
						<p className="flex justify-between gap-[1em] font-medium">
							<span className="truncate">{row.name}</span>
							{money(row.amount, row.currency)}
						</p>
						<p className="text-soft mt-[0.2em] text-[0.93em]">
							{row.order_number} · {status}
						</p>
					</li>
				))}
			</ul>
		</>
	);
}
