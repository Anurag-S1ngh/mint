import { ShieldCheck } from "lucide-react";
import type { CSSProperties } from "react";

import { Feature } from "./features";
import { Tick } from "./icon";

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
			<div className="bg-night relative flex size-full items-center justify-center">
				{[88, 64, 40].map((size, index) => (
					<span
						key={size}
						className="pop absolute rounded-full border border-white/12"
						style={
							{
								width: `${size}cqw`,
								height: `${size}cqw`,
								"--delay": `${(2 - index) * 140}ms`,
							} as CSSProperties
						}
					/>
				))}
				<span className="bg-blue relative flex size-[24cqw] items-center justify-center rounded-full text-white">
					<ShieldCheck strokeWidth={1.75} className="size-[11cqw]" />
				</span>
				<span className="pop absolute top-[17%] left-[9%] flex items-center gap-[1.6cqw] rounded-full bg-white py-[1.6cqw] pr-[3.4cqw] pl-[1.8cqw] text-[3.3cqw] font-semibold">
					<Tick className="size-[4.6cqw] bg-[#0aa96a] text-white" />
					Confirmed
				</span>
				<span className="pop absolute right-[7%] bottom-[16%] rounded-full bg-[#333332] px-[3.4cqw] py-[1.8cqw] text-[3.3cqw] font-medium text-white">
					Held: its signature doesn't match
				</span>
			</div>
		</Feature>
	);
}
