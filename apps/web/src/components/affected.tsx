import type { CSSProperties, ReactNode } from "react";

import { clock, duration, money } from "@/lib/format";
import { useSeen } from "@/lib/motion";
import { OUTAGE, ROWS } from "@/lib/recorded";
import { outageTitle } from "@/lib/status";
import { Dot, type Fill } from "./bars";
import { Heading } from "./basics";

/** Three things a report tells you, drawn from a real one. */
export function Affected() {
	const seen = useSeen<HTMLDivElement>();
	return (
		<section className="mx-auto max-w-6xl px-5 pt-24 md:pt-36">
			<Heading>Who is affected</Heading>
			<p className="text-soft mt-5 max-w-xl text-base leading-relaxed text-pretty">
				Retries fix the events, but not the customers. Each outage opens its
				report of customers, orders, amounts and status.
			</p>
			<div
				{...seen}
				className="mt-10 grid gap-4 md:mt-12 md:grid-cols-3 md:grid-rows-2 lg:gap-5"
			>
				<Card
					title="Every customer"
					text="Who paid, how much, and if it arrived."
					className="md:col-span-2 md:row-span-2"
				>
					<Customers />
				</Card>
				<Card
					title="What happened"
					text="When it broke and when it came back."
					delay={60}
				>
					<DownAndBack />
				</Card>
				<Card
					title="A list to send"
					text="Download it for your support team."
					delay={120}
				>
					<List />
				</Card>
			</div>
			<p className="text-soft mt-5 text-sm">
				A real outage of a test app, with made-up orders.
			</p>
		</section>
	);
}

/** A drawing, and below it what it shows. Screen readers skip the drawing. */
function Card(props: {
	title: string;
	text: string;
	className?: string;
	delay?: number;
	children: ReactNode;
}) {
	return (
		<article
			className={`pop bg-cream-light flex min-w-0 flex-col overflow-hidden rounded-[20px] p-6 lg:p-7 ${props.className ?? ""}`}
			style={{ "--delay": `${props.delay ?? 0}ms` } as CSSProperties}
		>
			<div aria-hidden="true" className="flex flex-1 flex-col">
				{props.children}
			</div>
			<h3 className="heading mt-5 text-xl">{props.title}</h3>
			<p className="text-soft mt-1 text-pretty">{props.text}</p>
		</article>
	);
}

/** The first of the list. The last one fades out, because there are more. */
function Customers() {
	// Each one arrives while you watch.
	const seen = useSeen<HTMLUListElement>("0px 0px -25% 0px");
	return (
		<>
			<p className="heading text-2xl leading-tight text-balance lg:text-3xl">
				{outageTitle(OUTAGE)}
			</p>
			<ul
				{...seen}
				className="divide-line mt-6 flex flex-1 flex-col divide-y rounded-t-2xl bg-white mask-b-from-60% px-4 sm:px-5 lg:px-7"
			>
				{ROWS.slice(0, 3).map((row, index) => (
					<li key={row.id} className="flex flex-1 flex-col justify-center py-5">
						<p className="flex justify-between gap-3 text-base font-medium md:text-xl">
							<span className="truncate">{row.name}</span>
							{money(row.amount, row.currency)}
						</p>
						<p className="text-soft mt-1 truncate text-base max-md:hidden">
							{row.order_number} · {row.email}
						</p>
						<p
							className="relative mt-1.5 text-sm *:flex *:items-center *:gap-2 md:mt-2.5 md:text-base md:*:gap-2.5"
							style={{ "--delay": `${300 + index * 350}ms` } as CSSProperties}
						>
							<span className="once-seen">
								<Dot fill="delivered" className="size-2 md:size-2.5" />
								Delivered
							</span>
							<span className="until-seen absolute inset-0">
								<Dot fill="waiting" isDown className="size-2 md:size-2.5" />
								Waiting
							</span>
						</p>
					</li>
				))}
			</ul>
		</>
	);
}

function DownAndBack() {
	return (
		<div className="flex flex-1 flex-col justify-center rounded-2xl bg-white px-5 py-5">
			<Moment fill="failed" title="Down" at={OUTAGE.started_at} />
			<p className="border-line text-soft my-1 ml-[5px] border-l-2 py-3 pl-[21px] text-sm">
				{duration(OUTAGE.recovered_at - OUTAGE.started_at)}
			</p>
			<Moment fill="delivered" title="Back" at={OUTAGE.recovered_at} />
		</div>
	);
}

function Moment(props: { fill: Fill; title: string; at: number }) {
	return (
		<p className="flex items-start gap-4">
			<Dot fill={props.fill} className="mt-[5px] size-3" />
			<span className="flex flex-1 flex-wrap justify-between gap-x-3">
				<span className="font-medium">{props.title}</span>
				<span className="text-soft font-figures">{clock(props.at)}</span>
			</span>
		</p>
	);
}

/** The file you get, running out of the card. */
function List() {
	const lines = [
		["Customer", "Email", "Order", "Amount"],
		...ROWS.map((row) => [
			row.name,
			row.email,
			row.order_number,
			money(row.amount, row.currency),
		]),
	];
	return (
		<>
			<div className="-mr-6 flex-1 rounded-l-2xl bg-white py-4 pl-5 whitespace-nowrap lg:-mr-7">
				<p className="font-medium">outage-{OUTAGE.app}.csv</p>
				<div className="text-soft mt-2 space-y-1 text-sm">
					{lines.slice(0, 3).map((cells) => (
						<p key={cells[0]}>{cells.map((cell) => `"${cell}"`).join(",")}</p>
					))}
				</div>
			</div>
			<span className="pill pill-cream pointer-events-none mt-3 self-start">
				Download the list
			</span>
		</>
	);
}
