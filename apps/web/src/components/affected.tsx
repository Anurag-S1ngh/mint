import { count, time } from "@/lib/format";
import { useSeen } from "@/lib/motion";
import { OUTAGE, ROWS } from "@/lib/recorded";
import { outageProgress, outageTitle, whatHappened } from "@/lib/status";
import { Mark } from "./bars";
import { Heading } from "./basics";
import { EventLine } from "./event-line";

/** What a report is for, next to a real one. */
export function Affected() {
	const seen = useSeen<HTMLDivElement>();
	return (
		<section className="mx-auto max-w-6xl px-5 pt-16 md:pt-24">
			<div
				{...seen}
				className="grid items-start gap-10 md:grid-cols-[2fr_3fr] md:gap-16 lg:gap-20"
			>
				<div className="[text-box:trim-start_cap_alphabetic]">
					<Heading>Who is affected</Heading>
					<p className="text-soft mt-5 max-w-md text-base leading-relaxed text-pretty">
						Retries fix the events, but not the customers. Each outage opens its
						report of customers, orders, amounts and status.
					</p>
				</div>
				<article className="pop bg-cream min-w-0 rounded-[20px] p-5 sm:p-8">
					<h3 className="heading text-2xl leading-tight text-balance sm:text-3xl">
						{outageTitle(OUTAGE)}
					</h3>
					<p className="mt-3">{outageProgress(OUTAGE)}</p>
					<p className="text-soft mt-1 text-sm">
						{whatHappened(OUTAGE, 0)}, from {time(OUTAGE.started_at)} to{" "}
						{time(OUTAGE.recovered_at)}.
					</p>
					<ul className="divide-line mt-6 divide-y rounded-2xl bg-white px-4 py-1 sm:px-6">
						{ROWS.map((row) => (
							<li key={row.id}>
								<EventLine
									event={row}
									status={`Delivered ${time(row.delivered_at)}`}
									mark={<Mark fill="delivered" isDown={false} />}
									isLink={false}
								/>
							</li>
						))}
					</ul>
					<p className="text-soft mt-5 text-sm">
						This shows {ROWS.length} of {count(OUTAGE.events, "event")}. A real
						outage of a test app, with made-up orders.
					</p>
				</article>
			</div>
		</section>
	);
}
