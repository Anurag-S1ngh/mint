import { Check, X } from "lucide-react";
import type { CSSProperties } from "react";

import { useInView } from "@/lib/motion";
import { Feature } from "./features";

export function Safety() {
	return (
		<Feature
			name="Security"
			title="Only real events get through"
			text="Mint checks the signature of every Stripe event. One it can't confirm is saved, but not sent on. Once your secret is right, the good ones go out by themselves."
			points={[
				"Checked as soon as it arrives",
				"A code proves that an app is yours",
				"Sent over HTTPS only",
			]}
		>
			<Verdicts />
		</Feature>
	);
}

/** Made up. A real one and a fake one take turns. */
const EVENTS = [
	{ name: "Grace Okafor", initials: "GO", amount: "€317.50", time: "2:14 pm" },
	{ amount: "€84.95", time: "2:16 pm" },
	{ name: "Daniel Novak", initials: "DN", amount: "€129.00", time: "2:21 pm" },
	{ amount: "€56.20", time: "2:27 pm" },
];

/**
 * A stack of events. The first is checked, then it goes up when it is real and
 * drops when it is fake, and the next one comes forward.
 */
function Verdicts() {
	const [ref, isInView] = useInView<HTMLDivElement>();
	return (
		<div
			ref={ref}
			data-resting={!isInView}
			className="verdicts mt-0! flex size-full flex-col items-center justify-center gap-[7cqw] pt-[5cqw] text-(length:--em)"
		>
			<div className="isolate grid">
				{EVENTS.map((event, place) => (
					<div
						key={event.time}
						className={`${event.name ? "event-sent" : "event-held"} border-line shadow-soft w-[84cqw] rounded-[1.3em] border bg-white px-[1.2em] whitespace-nowrap [grid-area:1/1] md:w-[68cqw]`}
						style={{ "--place": place } as CSSProperties}
					>
						<EventDetails {...event} />
					</div>
				))}
			</div>
			<div className="verdict relative h-[3em] text-[1.4em] font-semibold whitespace-nowrap">
				<Fill colour="bg-[color-mix(in_srgb,var(--color-blue-light)_45%,white)]" />
				<Fill when="when-real" colour="bg-blue" />
				<Fill when="when-fake" colour="bg-down-light" />
				<div className="verdict-end verdict-icon [--side:-1]">
					<span className="when-checking">
						<span className="border-blue/25 border-t-blue block size-full animate-[spin_0.9s_linear_infinite] rounded-full border-[0.16em]" />
					</span>
					<span className="when-real text-white">
						<Check strokeWidth={3} className="verdict-mark size-full" />
					</span>
					<span className="when-fake text-night">
						<X strokeWidth={3} className="verdict-mark size-full" />
					</span>
				</div>
				<p className="verdict-words when-checking text-blue-dark">
					<span>Checking signature</span>
				</p>
				<p className="verdict-words when-real text-white">
					<span>Real event</span>
				</p>
				<p className="verdict-words when-fake text-night">
					<span>Fake event, held</span>
				</p>
			</div>
		</div>
	);
}

function EventDetails(props: Partial<(typeof EVENTS)[number]>) {
	const { name, initials, amount, time } = props;
	return (
		<>
			<div className="flex items-center gap-[0.8em] py-[1em]">
				<span
					className={`grid size-[2.7em] shrink-0 place-items-center rounded-full font-semibold ${name ? "bg-blue-light/45 text-blue-dark" : "bg-soft/20 text-soft"}`}
				>
					{initials ?? "?"}
				</span>
				<div>
					<p className="text-[1.15em] font-semibold">
						{name ?? "Unknown sender"}
					</p>
					<p className="text-soft text-[0.85em]">Order paid</p>
				</div>
				<div className="ml-auto text-right">
					<p className="text-[1.15em] font-semibold">{amount}</p>
					<p className="text-soft text-[0.85em]">{time}</p>
				</div>
			</div>
			<div className="border-line text-soft flex justify-between border-t py-[0.7em] text-[0.85em]">
				<span className="font-mono">checkout.session.completed</span>
				{name ? (
					<span>From Stripe</span>
				) : (
					<span className="event-doubt text-failed font-medium">
						Not from Stripe
					</span>
				)}
			</div>
		</>
	);
}

/** One colour of the pill: two halves that overlap and move apart, so it gets
 * wider without being stretched. */
function Fill(props: { when?: string; colour: string }) {
	return (
		<div className={`absolute inset-0 ${props.when ?? ""}`}>
			<span className={`verdict-end [--side:-1] ${props.colour}`} />
			<span className={`verdict-end [--side:1] ${props.colour}`} />
		</div>
	);
}
