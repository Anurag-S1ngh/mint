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
	{ name: "Grace Okafor", amount: "€317.50" },
	{ name: "Amelia Clarke", amount: "€84.95", isFake: true },
	{ name: "Daniel Novak", amount: "€129.00" },
	{ name: "Priya Raman", amount: "€56.20", isFake: true },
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
						key={event.name}
						className={`${event.isFake ? "event-held" : "event-sent"} border-line shadow-soft flex w-[62cqw] items-center justify-between rounded-[1.3em] border bg-white px-[1.4em] py-[1.2em] [grid-area:1/1]`}
						style={{ "--place": place } as CSSProperties}
					>
						<div>
							<p className="text-[1.15em] font-semibold">{event.name}</p>
							<p className="text-soft">Order paid</p>
						</div>
						<p className="text-[1.15em] font-semibold">{event.amount}</p>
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
