import type { CSSProperties, ReactNode } from "react";

import { count, money, time } from "@/lib/format";
import { lean, useSeen, useTurns } from "@/lib/motion";
import { OUTAGE, ROWS } from "@/lib/recorded";
import { outageProgress, outageTitle, whatHappened } from "@/lib/status";
import { Face } from "./characters";
import { Tick } from "./icon";
import { Roll } from "./roll";

/** A colour for each of the customers, and what stands for their order. */
const LOOKS = [
	{ color: "#00b3ff", thing: <Parcel /> },
	{ color: "#ffce6d", thing: <Lamp /> },
	{ color: "#0aa96a", thing: <Mug /> },
	{ color: "#ff7a4d", thing: <Bag /> },
];

/** A real outage report, taken apart. Every card shows the same customer. */
export function Affected() {
	const seen = useSeen<HTMLUListElement>();
	const { turn, pick } = useTurns(ROWS.length, seen["data-near"]);
	const chosen = turn % ROWS.length;
	const row = ROWS[chosen];
	return (
		<section className="mx-auto max-w-6xl px-5 pt-16 pb-12 md:pt-28 md:pb-16">
			<h2 className="sr-only">Who is affected</h2>
			<ul
				{...seen}
				className="grid grid-cols-1 gap-5 md:auto-rows-fr md:grid-cols-2 lg:grid-cols-3 lg:gap-8"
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
								className={`flex flex-1 items-center gap-4 rounded-[21px] px-4 py-3 text-left transition-colors duration-500 focus-visible:-outline-offset-2 focus-visible:outline-white ${
									index === chosen ? "bg-[#333332]" : ""
								}`}
							>
								<svg
									aria-hidden="true"
									viewBox="-50 -50 100 100"
									className="size-11 shrink-0"
								>
									<circle r="50" fill={LOOKS[index]?.color} />
									<g transform="translate(0 -6)">
										<Face
											mood={index === chosen ? "happy" : "calm"}
											wide={17}
										/>
									</g>
								</svg>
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
						<p className="ringing flex items-center gap-2.5 rounded-full bg-[#0aa96a] py-2 pr-6 pl-3 text-2xl font-semibold tracking-tight text-white">
							<Tick className="size-7 fill-white stroke-[#0aa96a]" />
							Delivered
						</p>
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
								<Tick className="fill-blue relative size-5 shrink-0 stroke-white" />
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
									className={`w-2.5 rounded-full transition-all duration-500 ${index === chosen ? "h-5" : "h-2.5 opacity-40"}`}
									style={{ backgroundColor: LOOKS[index]?.color }}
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
			style={{ "--delay": `${props.index * 90}ms` } as CSSProperties}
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
				const look = LOOKS[index % ROWS.length];
				const from = ((((index - turn) % places) + places + 4) % places) - 4;
				return (
					<div
						// biome-ignore lint/suspicious/noArrayIndexKey: its place is what it is
						key={index}
						className="absolute top-0 left-1/2 -ml-12 size-24 transition-[translate,scale,opacity] duration-700 ease-(--ease-spring)"
						style={{
							translate: `${from * 100}px 0`,
							scale: from === 0 ? 1 : 0.8,
							opacity: Math.abs(from) > 2 ? 0 : 1,
						}}
					>
						<svg aria-hidden="true" viewBox="0 0 96 96" className="size-full">
							<circle cx="48" cy="48" r="48" fill={look?.color} />
							{look?.thing}
						</svg>
					</div>
				);
			})}
			<p className="text-soft absolute inset-x-0 bottom-0 text-center">
				{ROWS[turn % ROWS.length]?.order_number}
			</p>
		</div>
	);
}

const line = {
	fill: "none",
	stroke: "#343433",
	strokeWidth: 5,
	strokeLinecap: "round",
	strokeLinejoin: "round",
} as const;

function Parcel() {
	return (
		<>
			<rect x="24" y="32" width="48" height="40" rx="7" fill="#e8b27a" />
			<path d="M24 44v-5a9 9 0 0 1 9 -9h30a9 9 0 0 1 9 9v5z" fill="#f6cc99" />
			<path d="M42 30h12v20l-6 -4l-6 4z" fill="#fff" />
			<path {...line} strokeWidth="4" d="M56 63h8" />
		</>
	);
}

function Lamp() {
	return (
		<>
			<path {...line} d="M48 46v24M36 72h24" />
			<path
				d="M39 24h18a4 4 0 0 1 4 3l7 18a4 4 0 0 1 -4 5H32a4 4 0 0 1 -4 -5l7 -18a4 4 0 0 1 4 -3z"
				fill="#ff3f00"
			/>
			<path d="M40 24h7l-5 26h-9z" fill="#fff" opacity=".25" />
		</>
	);
}

function Mug() {
	return (
		<>
			<path
				{...line}
				stroke="#fff"
				strokeWidth="6"
				d="M62 44h5a8 8 0 0 1 0 16h-5"
			/>
			<path
				d="M28 36h36v24a12 12 0 0 1 -12 12H40a12 12 0 0 1 -12 -12z"
				fill="#fff"
			/>
			<path d="M46 62l-8 -8a5 5 0 0 1 8 -6a5 5 0 0 1 8 6z" fill="#ff3f00" />
			<path
				{...line}
				stroke="#fff"
				strokeWidth="4"
				d="M40 28q-4 -4 0 -8M52 28q-4 -4 0 -8"
			/>
		</>
	);
}

function Bag() {
	return (
		<>
			<path {...line} d="M38 42v-7a10 10 0 0 1 20 0v7" />
			<path
				d="M31 38h34a4 4 0 0 1 4 4l3 26a5 5 0 0 1 -5 6H29a5 5 0 0 1 -5 -6l3 -26a4 4 0 0 1 4 -4z"
				fill="#fff"
			/>
			<path {...line} strokeWidth="4" d="M41 54q7 8 14 0" />
		</>
	);
}
