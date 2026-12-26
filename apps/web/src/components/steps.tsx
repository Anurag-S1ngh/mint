import type { CSSProperties, ReactNode } from "react";

import { count, duration, time } from "@/lib/format";
import { useSeen } from "@/lib/motion";
import { EVENTS, OUTAGE, TRIES } from "@/lib/recorded";
import { Heading } from "./basics";
import { Icon } from "./icon";
import { Panel, Phone, PhoneBars } from "./phone";

/** Up to when it worked again: what had arrived, and what the app had. */
const UNTIL = OUTAGE.recovered_at - OUTAGE.began;
const LASTED = duration(OUTAGE.recovered_at - OUTAGE.started_at);
const ARRIVED = EVENTS.filter((event) => event.arrived < UNTIL);

export function Steps() {
	const seen = useSeen<HTMLOListElement>();
	return (
		<section
			id="how"
			className="mx-auto max-w-6xl px-5 pt-12 pb-24 md:pt-20 md:pb-36"
		>
			<Heading>Mint keeps trying until your app has it</Heading>
			<ol
				{...seen}
				className="mt-10 grid grid-cols-1 gap-12 md:mt-14 md:grid-cols-3 md:gap-5 lg:gap-8"
			>
				<Step
					index={0}
					name="Saved"
					icon="save"
					color="text-blue"
					text="Mint saves every webhook before it sends it on."
				>
					<Phone
						page="Now"
						at={OUTAGE.recovered_at}
						title={`${OUTAGE.app} has been failing for ${LASTED}. ${count(OUTAGE.events, "event")} are saved and waiting.`}
					>
						<Panel>
							<p className="heading text-[1.25em]">{OUTAGE.app}</p>
							<p className="text-down font-medium">
								Down. {OUTAGE.events} waiting, sent as soon as it works.
							</p>
							<PhoneBars
								fills={ARRIVED.map((event) =>
									event.delivered < UNTIL ? "delivered" : "waiting",
								)}
							/>
						</Panel>
					</Phone>
				</Step>
				<Step
					index={1}
					name="Retried"
					icon="again"
					color="text-soft"
					text={`This event took ${count(TRIES.count, "try", "tries")} over ${duration(TRIES.took)}, until ${OUTAGE.app} had it.`}
				>
					<Phone
						page="Events"
						at={OUTAGE.settled_at}
						title={`${OUTAGE.app} got it.`}
					>
						<Panel>
							<Tries />
							<p className="mt-[1.1em] flex justify-between font-medium">
								Got it
								<span className="text-soft font-normal">
									{time(OUTAGE.settled_at)}
								</span>
							</p>
						</Panel>
					</Phone>
				</Step>
				<Step
					index={2}
					name="Delivered"
					icon="tick"
					color="text-[#087a4c]"
					text="The waiting events send by themselves as soon as it works again."
				>
					<Phone page="Now" at={OUTAGE.settled_at} title="Nothing needs you.">
						<Panel>
							<p className="heading text-[1.25em]">{OUTAGE.app}</p>
							<p className="text-soft">
								Working. It has everything we sent it.
							</p>
							<PhoneBars fills={ARRIVED.map(() => "delivered")} />
						</Panel>
						<p className="heading mt-[1.1em] text-[1.25em]">Last outage</p>
						<p className="mt-[0.3em]">
							{OUTAGE.app} was down for {LASTED}. {OUTAGE.delivered} of{" "}
							{count(OUTAGE.events, "event")} delivered.
						</p>
					</Phone>
				</Step>
			</ol>
		</section>
	);
}

function Step(props: {
	index: number;
	name: string;
	icon: "save" | "again" | "tick";
	color: string;
	text: string;
	children: ReactNode;
}) {
	return (
		<li
			className="pop"
			style={{ "--delay": `${props.index * 50}ms` } as CSSProperties}
		>
			<div
				aria-hidden="true"
				className="bg-cream-light @container flex aspect-[7/8] items-start justify-center overflow-hidden rounded-[20px]"
			>
				{props.children}
			</div>
			<div className="mt-6 text-center">
				<h3
					className={`inline-flex items-center gap-2.5 text-lg font-medium ${props.color}`}
				>
					<span className="flex size-6 items-center justify-center rounded-full bg-current">
						<span className="flex text-white [&>svg]:ml-0 [&>svg]:size-3.5">
							<Icon name={props.icon} />
						</span>
					</span>
					{props.name}
				</h3>
				<p className="text-soft mx-auto mt-2 max-w-72 text-pretty">
					{props.text}
				</p>
			</div>
		</li>
	);
}

/** Round the event, one piece for each try. The last one got through. */
function Tries() {
	const piece = 360 / TRIES.count;
	const point = (degrees: number) => {
		// The last piece ends up at the bottom.
		const angle = ((degrees + 90 + piece / 2) * Math.PI) / 180;
		return `${(Math.cos(angle) * 100).toFixed(2)} ${(Math.sin(angle) * 100).toFixed(2)}`;
	};
	return (
		<div className="relative">
			<svg aria-hidden="true" viewBox="-114 -114 228 228" className="w-full">
				{Array.from({ length: TRIES.count }, (_, index) => (
					<path
						// biome-ignore lint/suspicious/noArrayIndexKey: its place is what it is
						key={index}
						className={`pop ${index === TRIES.count - 1 ? "stroke-blue" : "stroke-blue/20"}`}
						style={{ "--delay": `${100 + index * 50}ms` } as CSSProperties}
						d={`M${point(index * piece + 10)}A100 100 0 0 1 ${point((index + 1) * piece - 10)}`}
						fill="none"
						strokeLinecap="round"
						strokeWidth="22"
					/>
				))}
			</svg>
			<div className="absolute inset-0 flex flex-col items-center justify-center">
				<p className="heading text-[2.4em] leading-none">
					{count(TRIES.count, "try", "tries")}
				</p>
				<p className="text-soft mt-[0.5em]">over {duration(TRIES.took)}</p>
			</div>
		</div>
	);
}
