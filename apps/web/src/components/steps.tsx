import type { CSSProperties, ReactNode } from "react";

import { count, duration } from "@/lib/format";
import { useSeen } from "@/lib/motion";
import { EVENTS, OUTAGE, TRIES } from "@/lib/recorded";
import { Heading } from "./basics";
import { Block } from "./characters";
import { Icon } from "./icon";

/** Up to when it worked again: what had arrived, and what the app had. */
const UNTIL = OUTAGE.recovered_at - OUTAGE.began;
const ARRIVED = EVENTS.filter((event) => event.arrived < UNTIL);

export function Steps() {
	const seen = useSeen<HTMLOListElement>();
	return (
		<section className="mx-auto max-w-6xl px-5 pt-12 pb-24 md:pt-20 md:pb-36">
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
					<Phone at={OUTAGE.recovered_at}>
						<p className="mt-[0.2em] text-[#ff8a5c]">
							Down. {OUTAGE.events} waiting, sent as soon as it works.
						</p>
						<Events
							filled={ARRIVED.map((event) => event.delivered < UNTIL)}
							waiting="border-[#ff8a5c]"
						/>
					</Phone>
				</Step>
				<Step
					index={1}
					name="Retried"
					icon="again"
					color="text-soft"
					text={`This event took ${count(TRIES.count, "try", "tries")} over ${duration(TRIES.took)}, until ${OUTAGE.app} had it.`}
				>
					<Phone at={OUTAGE.recovered_at}>
						<div className="mt-[0.9em] rounded-[1.2em] bg-white p-[0.9em]">
							<Tries />
						</div>
						<div className="mt-[0.6em] rounded-[1.2em] bg-[#1f1f1e] p-[0.9em] text-center leading-tight">
							<p className="text-[1.5em] font-semibold">
								{count(TRIES.count, "try", "tries")}
							</p>
							<p className="mt-[0.2em] text-[#a3a19d]">
								{duration(TRIES.took)}
							</p>
						</div>
					</Phone>
				</Step>
				<Step
					index={2}
					name="Delivered"
					icon="tick"
					color="text-[#087a4c]"
					text="The waiting events send by themselves as soon as it works again."
				>
					<Phone at={OUTAGE.settled_at}>
						<div className="mt-[0.9em] rounded-[1.2em] bg-[#1f1f1e] py-[1.1em] text-center">
							<p className="text-[3.6em] leading-none font-semibold tracking-tight">
								{OUTAGE.delivered}
							</p>
							<p className="mt-[0.5em] text-[#a3a19d]">events delivered</p>
						</div>
						<Events
							filled={Array.from({ length: OUTAGE.delivered }, () => true)}
							waiting=""
						/>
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
			style={{ "--delay": `${props.index * 120}ms` } as CSSProperties}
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

/** All its sizes are in em, so it grows and shrinks with its card. */
function Phone(props: { at: number; children: ReactNode }) {
	return (
		<div className="relative mt-[7cqw] h-[36em] w-[18.5em] shrink-0 text-[3.6cqw] leading-normal text-white">
			<span className="absolute top-[7em] -left-[0.2em] h-[1.6em] w-[1em] rounded-[0.2em] bg-[#4a4a47]" />
			<span className="absolute top-[10em] -left-[0.2em] h-[3em] w-[1em] rounded-[0.2em] bg-[#4a4a47]" />
			<span className="absolute top-[11em] -right-[0.2em] h-[4.6em] w-[1em] rounded-[0.2em] bg-[#4a4a47]" />
			<div className="relative h-full rounded-[3.3em] bg-linear-to-br from-[#8a8a85] via-[#3b3b39] to-[#6f6f6a] p-[0.2em]">
				<div className="flex h-full flex-col rounded-[3.1em] border-[0.35em] border-black bg-[#0c0c0c] px-[1.4em] py-[0.9em]">
					<Bar at={props.at} />
					<p className="mt-[1em] text-[1.35em] font-semibold">{OUTAGE.app}</p>
					{props.children}
				</div>
			</div>
		</div>
	);
}

/** The top of the phone. */
function Bar({ at }: { at: number }) {
	return (
		<div className="flex items-center justify-between px-[0.6em] font-semibold">
			<span className="w-[4em]">
				{new Date(at).toLocaleTimeString(undefined, {
					hour: "numeric",
					minute: "2-digit",
					hourCycle: "h23",
				})}
			</span>
			<span className="h-[1.5em] w-[5em] rounded-full bg-black" />
			<span className="flex w-[4em] items-end justify-end gap-[0.15em]">
				{[0.35, 0.5, 0.65, 0.8].map((height) => (
					<span
						key={height}
						className="w-[0.2em] rounded-full bg-white"
						style={{ height: `${height}em` }}
					/>
				))}
				<span className="ml-[0.3em] h-[0.8em] w-[1.6em] rounded-[0.25em] bg-white" />
			</span>
		</div>
	);
}

/** One block for each event, as in the app. */
function Events({ filled, waiting }: { filled: boolean[]; waiting: string }) {
	return (
		<div className="mt-[1em] grid grid-cols-5 gap-[0.5em]">
			{filled.map((isFilled, index) => (
				<span
					// biome-ignore lint/suspicious/noArrayIndexKey: nothing else tells them apart
					key={index}
					style={{ "--delay": `${400 + index * 45}ms` } as CSSProperties}
					className={`pop h-[2.3em] rounded-[0.7em] border-[0.17em] ${isFilled ? "border-[#4d57ff] bg-[#4d57ff]" : waiting}`}
				/>
			))}
		</div>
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
		<svg aria-hidden="true" viewBox="-120 -120 240 240" className="w-full">
			{Array.from({ length: TRIES.count }, (_, index) => {
				const d = `M${point(index * piece + 11)}A100 100 0 0 1 ${point((index + 1) * piece - 11)}`;
				const isLast = index === TRIES.count - 1;
				return (
					<g
						// biome-ignore lint/suspicious/noArrayIndexKey: its place is what it is
						key={index}
						className="pop"
						style={{ "--delay": `${500 + index * 350}ms` } as CSSProperties}
						fill="none"
						strokeLinecap="round"
					>
						<path d={d} stroke="var(--color-blue)" strokeWidth="24" />
						{!isLast && <path d={d} stroke="#fff" strokeWidth="16" />}
					</g>
				);
			})}
			<g transform="translate(0 -8) scale(.66)">
				<g className="bob origin-center [transform-box:fill-box]">
					<Block color="var(--color-blue)" onDark />
				</g>
			</g>
		</svg>
	);
}
