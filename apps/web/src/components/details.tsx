import { NORMAL, SPED_UP } from "@mint/senders/timing";
import { ArrowRight, Download, FileText, Link2 } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { count, duration } from "@/lib/format";
import { useSeen } from "@/lib/motion";
import { OUTAGE } from "@/lib/recorded";
import { Heading } from "./basics";

/** Smaller things. The title stays in view while they go by. */
export function Details() {
	const seen = useSeen<HTMLUListElement>();
	return (
		<section className="mx-auto max-w-6xl px-5">
			<div className="border-line grid gap-10 border-t py-16 md:grid-cols-2 md:gap-16 md:py-24 lg:gap-20">
				<div className="self-start [text-box:trim-start_cap_alphabetic] md:sticky md:top-16">
					<Heading>Small things that help</Heading>
					<p className="text-soft mt-5 max-w-md text-base leading-relaxed text-pretty">
						For when you try it, and for the day something breaks.
					</p>
				</div>
				<ul {...seen} className="space-y-10 md:space-y-12">
					<Detail
						index={0}
						name="See a whole outage in a minute"
						text="In the demo you can speed up time. The same code retries and alerts, only the waits are shorter."
					>
						<p className="flex items-center gap-4 text-2xl font-semibold tracking-tight">
							<span className="text-soft line-through decoration-2">
								{duration(NORMAL.alertAfter)}
							</span>
							<ArrowRight strokeWidth={2.5} className="text-blue size-6" />
							{duration(SPED_UP.alertAfter)}
						</p>
					</Detail>
					<Detail
						index={1}
						name="Take the list with you"
						text="Download an outage report as a CSV file, with each customer, email, order and amount, to write to the people it touched."
					>
						<p className="border-line flex items-center gap-3.5 rounded-2xl border bg-white p-3.5 pr-4">
							<span className="bg-cream flex size-11 items-center justify-center rounded-xl">
								<FileText className="text-blue size-5" />
							</span>
							<span>
								<span className="block font-semibold">
									outage-{OUTAGE.app}.csv
								</span>
								<span className="text-soft text-sm">
									{count(OUTAGE.events, "event")}
								</span>
							</span>
							<Download className="text-soft ml-5 size-5" />
						</p>
					</Detail>
					<Detail
						index={2}
						name="Open it on your phone"
						text="Make a private link to see the same sandbox on another device. A new link turns off the old one."
					>
						<p className="border-line flex items-center gap-3 rounded-full border bg-white px-5 py-3 font-medium">
							<Link2 className="text-blue size-5" />
							/open#
							<span className="text-soft -ml-3 tracking-widest">••••••••</span>
						</p>
					</Detail>
				</ul>
			</div>
		</section>
	);
}

function Detail(props: {
	index: number;
	name: string;
	text: string;
	children: ReactNode;
}) {
	return (
		<li
			className="pop"
			style={{ "--delay": `${props.index * 40}ms` } as CSSProperties}
		>
			<div
				aria-hidden="true"
				className="bg-cream-light flex h-56 items-center justify-center rounded-[20px] px-4"
			>
				{props.children}
			</div>
			<h3 className="text-blue mt-5 font-semibold">{props.name}</h3>
			<p className="text-soft mt-1.5 text-base leading-relaxed text-pretty">
				{props.text}
			</p>
		</li>
	);
}
