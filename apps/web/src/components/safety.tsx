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
			<Scenes />
		</Feature>
	);
}

/** Made up, and much shorter than real ones. Both lines are as long. */
const REAL = {
	name: "Grace Okafor",
	amount: "€317.50",
	onEvent: "9f3ac27e41bd",
	workedOut: "9f3ac27e41bd",
};
const FAKE = {
	name: "Amelia Clarke",
	amount: "€84.95",
	onEvent: "5b1c8e02d7fa",
	workedOut: "5e90c7a2d41b",
};

/**
 * A real event is let through, then a fake one is held, over and over. Without
 * motion both results show, one above the other.
 */
function Scenes() {
	const [ref, isInView] = useInView<HTMLDivElement>();
	return (
		<div
			ref={ref}
			data-resting={!isInView}
			className="scenes mt-0! size-full text-(length:--em)"
		>
			<p className="scene-box left-(--edge)">Orders</p>
			<p className="scene-box right-(--edge)">Held</p>
			<Scene {...REAL} />
			<Scene {...FAKE} isFake />
		</div>
	);
}

function Scene(props: typeof REAL & { isFake?: boolean }) {
	const { name, amount, onEvent, workedOut, isFake } = props;
	return (
		<div
			className="scene"
			style={
				{
					"--start": isFake ? "4s" : "0s",
					"--side": isFake ? 1 : -1,
				} as CSSProperties
			}
		>
			<p className="flex justify-between text-[1.15em] font-semibold">
				<span>{name}</span>
				<span>{amount}</span>
			</p>
			<div className="mt-[0.7em] flex items-center justify-between leading-[1.8]">
				<div className="text-soft text-[0.92em] leading-[1.957]">
					<p>Signature on the event</p>
					<p>Signature we worked out</p>
				</div>
				{/* In columns, so what is compared lights up as one. */}
				<div className="flex font-mono">
					{[...onEvent].map((sign, place) => {
						const other = workedOut[place];
						const pair = (
							<>
								{sign}
								<br />
								{other}
							</>
						);
						const isMarked = isFake ? sign !== other : true;
						return (
							// biome-ignore lint/suspicious/noArrayIndexKey: they never move
							<span key={place} className="relative">
								{pair}
								{isMarked && (
									<span
										className={`scene-sign absolute inset-0 bg-white ${isFake ? "text-failed" : "text-blue"}`}
										style={{ "--place": place } as CSSProperties}
									>
										{pair}
									</span>
								)}
							</span>
						);
					})}
				</div>
			</div>
			<p
				className={`scene-pill mt-[0.75em] w-fit rounded-full px-[0.8em] py-[0.2em] font-medium ${isFake ? "bg-soft/35 text-night" : "bg-blue-light/40 text-blue-dark"}`}
			>
				{isFake ? "Held, not sent on" : "Confirmed"}
			</p>
		</div>
	);
}
