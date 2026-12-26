import { Coffee, Lamp, Package, ShoppingBag } from "lucide-react";
import { type CSSProperties, type ReactNode, useRef } from "react";

import { count, money, time } from "@/lib/format";
import { lean, useOnScreen, useSeen, useTurns } from "@/lib/motion";
import { OUTAGE, ROWS } from "@/lib/recorded";
import { outageProgress, outageTitle, whatHappened } from "@/lib/status";
import { Tick } from "./icon";
import { Roll } from "./roll";

/** Stands for each of the four orders. */
const THINGS = [Package, Lamp, Coffee, ShoppingBag];

const initials = (name: string) =>
	name
		.split(" ")
		.map((part) => part[0])
		.slice(0, 2)
		.join("");

/** A real outage report, taken apart. Every card shows the same customer. */
export function Affected() {
	const seen = useSeen<HTMLUListElement>();
	const { turn, pick } = useTurns(ROWS.length, useOnScreen(seen.ref));
	const chosen = turn % ROWS.length;
	const row = ROWS[chosen];
	return (
		<section className="mx-auto max-w-6xl px-5 pt-16 md:pt-24">
			<h2 className="sr-only">Who is affected</h2>
			<ul
				{...seen}
				className="grid grid-cols-1 gap-5 md:auto-rows-fr md:grid-cols-2 lg:grid-cols-3 lg:gap-6"
			>
				<Card
					index={0}
					name="Customers"
					text={outageTitle(OUTAGE)}
					className="md:row-span-2"
					isStill
				>
					<div className="bg-night -mr-8 ml-6 flex flex-1 flex-col gap-1 rounded-[26px] p-1.5 pr-8 shadow-[0_16px_40px_rgb(23_23_23/0.22)]">
						{ROWS.map((one, index) => (
							<button
								key={one.id}
								type="button"
								aria-pressed={index === chosen}
								onClick={() => pick(index)}
								className={`flex flex-1 items-center gap-4 rounded-[21px] px-4 py-3 text-left transition-colors duration-200 focus-visible:-outline-offset-2 focus-visible:outline-white ${
									index === chosen ? "bg-[#333332]" : ""
								}`}
							>
								<span
									aria-hidden="true"
									className={`flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white transition-colors duration-200 ${index === chosen ? "bg-blue" : "bg-[#333332]"}`}
								>
									{initials(one.name)}
								</span>
								<span className="min-w-0 text-sm text-[#b5b3af]">
									<span className="block text-base font-semibold text-white">
										{one.name}
									</span>
									<span className="block truncate">{one.email}</span>
									Delivered {time(one.delivered_at)}
								</span>
							</button>
						))}
					</div>
				</Card>
				<Card index={1} name="Status" text={outageProgress(OUTAGE)}>
					<div aria-hidden="true" className="m-auto">
						<Delivered />
					</div>
				</Card>
				<Card
					index={2}
					name="What happened"
					text={`${whatHappened(OUTAGE, 0)}, from ${time(OUTAGE.started_at)} to ${time(OUTAGE.recovered_at)}.`}
				>
					<ol
						aria-hidden="true"
						className="border-line text-blue my-auto -mr-8 ml-6 rounded-2xl border bg-white [mask-image:linear-gradient(to_right,#000_65%,transparent_92%)] px-4 text-sm font-medium"
					>
						{[
							[`${OUTAGE.app} stopped working`, OUTAGE.started_at],
							[`${OUTAGE.app} worked again`, OUTAGE.recovered_at],
							[
								`All ${count(OUTAGE.events, "event")} delivered`,
								OUTAGE.settled_at,
							],
						].map(([text, at], index) => (
							<li
								key={text}
								className="relative flex items-center gap-3 not-first:before:absolute not-first:before:top-[-0.9rem] not-first:before:left-[9px] not-first:before:h-7 not-first:before:w-0.5 not-first:before:bg-current"
							>
								<Tick className="bg-blue relative size-5 text-white" />
								<span
									className={`flex flex-1 justify-between gap-4 py-2.5 whitespace-nowrap ${index > 0 ? "border-line border-t" : ""}`}
								>
									{text}
									<span className="text-soft font-normal">
										{time(Number(at))}
									</span>
								</span>
							</li>
						))}
					</ol>
				</Card>
				<Card
					index={3}
					name="Amounts"
					text="A real outage of a test app, with made-up orders."
				>
					<div
						aria-hidden="true"
						className="border-line my-auto mr-6 -ml-6 flex items-center justify-end gap-4 rounded-r-3xl border bg-white py-5 pr-5 text-right"
					>
						<div>
							<p className="text-night text-3xl font-semibold tracking-tight">
								<Roll>
									{money(row?.amount ?? 0, row?.currency ?? "") ?? ""}
								</Roll>
							</p>
							<p className="text-soft">{row?.name}</p>
						</div>
						<div className="border-line flex flex-col items-center gap-1.5 rounded-full border-2 p-2">
							{ROWS.map((one, index) => (
								<span
									key={one.id}
									className={`w-2.5 rounded-full transition-all duration-200 ${index === chosen ? "bg-blue h-5" : "bg-cream-dark h-2.5"}`}
								/>
							))}
						</div>
					</div>
				</Card>
				<Card
					index={4}
					name="Orders"
					text={`This shows ${ROWS.length} of ${count(OUTAGE.events, "event")}.`}
				>
					<Wheel turn={turn} />
				</Card>
			</ul>
		</section>
	);
}

/** Its ring goes on and on, but only while someone can see it. */
function Delivered() {
	const ref = useRef<HTMLParagraphElement>(null);
	return (
		<p
			ref={ref}
			data-on={useOnScreen(ref)}
			className="ringing flex items-center gap-2.5 rounded-full bg-[#0aa96a] py-2 pr-6 pl-3 text-2xl font-semibold tracking-tight text-white"
		>
			<Tick className="size-7 bg-white text-[#0aa96a]" />
			Delivered
		</p>
	);
}

function Card(props: {
	index: number;
	name: string;
	text: string;
	className?: string;
	/** It has buttons, so it stays where it is under the pointer. */
	isStill?: boolean;
	children: ReactNode;
}) {
	return (
		<li
			className={`pop ${props.className ?? ""}`}
			style={{ "--delay": `${props.index * 40}ms` } as CSSProperties}
		>
			<div
				{...(props.isStill ? {} : lean)}
				className="leaning bg-cream-light flex h-full min-h-[17rem] flex-col overflow-hidden rounded-[20px] pt-6"
			>
				<div className="flex flex-1 flex-col">{props.children}</div>
				<div className="p-6">
					<h3 className="text-night text-base font-semibold">{props.name}</h3>
					<p className="text-soft mt-1 min-h-[2lh] text-pretty">{props.text}</p>
				</div>
			</div>
		</li>
	);
}

/** The orders go round, twice each so that both sides are never empty. */
function Wheel({ turn }: { turn: number }) {
	const places = ROWS.length * 2;
	return (
		<div aria-hidden="true" className="relative my-auto h-36">
			{Array.from({ length: places }, (_, index) => {
				const Thing = THINGS[index % ROWS.length] ?? Package;
				const from = ((((index - turn) % places) + places + 4) % places) - 4;
				return (
					<div
						// biome-ignore lint/suspicious/noArrayIndexKey: its place is what it is
						key={index}
						className={`absolute top-0 left-1/2 -ml-12 flex size-24 items-center justify-center rounded-full border transition-[translate,scale,opacity,background-color,color] duration-400 ease-(--ease-spring) ${from === 0 ? "border-blue bg-blue text-white" : "border-line text-soft bg-white"}`}
						style={{
							translate: `${from * 100}px 0`,
							scale: from === 0 ? 1 : 0.8,
							opacity: Math.abs(from) > 2 ? 0 : 1,
						}}
					>
						<Thing strokeWidth={1.75} className="size-9" />
					</div>
				);
			})}
			<p className="text-soft absolute inset-x-0 bottom-0 text-center">
				{ROWS[turn % ROWS.length]?.order_number}
			</p>
		</div>
	);
}
