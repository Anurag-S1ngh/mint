import { Check } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { count, duration } from "@/lib/format";
import { useSeen } from "@/lib/motion";
import { EVENTS, OUTAGE, TRIES } from "@/lib/recorded";
import { Heading } from "./basics";
import { Icon } from "./icon";
import { Phone } from "./phone";

/** Up to when it worked again: what had arrived, and what the app had. */
const UNTIL = OUTAGE.recovered_at - OUTAGE.began;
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
					<Phone title={OUTAGE.app} at={OUTAGE.recovered_at}>
						<p className="mt-[0.2em] text-[#ff8a5c]">
							Down. {OUTAGE.events} waiting, sent as soon as it works.
						</p>
						<Events filled={ARRIVED.map((event) => event.delivered < UNTIL)} />
					</Phone>
				</Step>
				<Step
					index={1}
					name="Retried"
					icon="again"
					color="text-soft"
					text={`This event took ${count(TRIES.count, "try", "tries")} over ${duration(TRIES.took)}, until ${OUTAGE.app} had it.`}
				>
					<Phone title={OUTAGE.app} at={OUTAGE.recovered_at}>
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
					<Phone title={OUTAGE.app} at={OUTAGE.settled_at}>
						<div className="mt-[0.9em] rounded-[1.2em] bg-[#1f1f1e] py-[1.1em] text-center">
							<p className="text-[3.6em] leading-none font-semibold tracking-tight">
								{OUTAGE.delivered}
							</p>
							<p className="mt-[0.5em] text-[#a3a19d]">events delivered</p>
						</div>
						<Events
							filled={Array.from({ length: OUTAGE.delivered }, () => true)}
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

/** One bar for each event, as in the app. */
function Events({ filled }: { filled: boolean[] }) {
	return (
		<div className="mt-[1.2em] grid grid-cols-10 gap-y-[0.9em]">
			{filled.map((isFilled, index) => (
				<span
					// biome-ignore lint/suspicious/noArrayIndexKey: nothing else tells them apart
					key={index}
					style={{ "--delay": `${400 + index * 45}ms` } as CSSProperties}
					className={`pop mx-auto w-[0.55em] origin-bottom self-end rounded-full ${isFilled ? "h-[3.4em] bg-[#4d57ff]" : "h-[1.7em] bg-[#ff8a5c]"}`}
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
			<Check
				x="-34"
				y="-34"
				width="68"
				height="68"
				stroke="var(--color-blue)"
				strokeWidth="2.5"
			/>
		</svg>
	);
}
