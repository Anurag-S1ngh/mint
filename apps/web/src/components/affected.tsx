import type { CSSProperties, ReactNode } from "react";

import {
	hidden,
	IN,
	OUT,
	SOFT,
	shown,
	trackIn,
	useClock,
	WAIT,
} from "@/lib/clock";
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
					spoken={
						<ul>
							{CUSTOMERS.map((row) => (
								<li key={row.email}>
									{row.name}, {money(row.amount, row.currency)}, delivered
								</li>
							))}
						</ul>
					}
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

/** A drawing, and below it what it shows. Screen readers skip the drawing, and
 * read `spoken` instead. */
function Card(props: {
	title: string;
	text: string;
	className?: string;
	delay?: number;
	spoken?: ReactNode;
	children: ReactNode;
}) {
	return (
		<article
			className={`pop bg-cream-light relative flex min-w-0 flex-col overflow-hidden rounded-[20px] p-6 lg:p-7 ${props.className ?? ""}`}
			style={{ "--delay": `${props.delay ?? 0}ms` } as CSSProperties}
		>
			<div aria-hidden="true" className="flex flex-1 flex-col">
				{props.children}
			</div>
			<h3 className="heading mt-5 text-xl">{props.title}</h3>
			<p className="text-soft mt-1 text-pretty">{props.text}</p>
			{props.spoken && <div className="sr-only">{props.spoken}</div>}
		</article>
	);
}

/** The nine of the outage. The recording has the first four, the rest are made
 * up as well. */
const CUSTOMERS = [
	...ROWS,
	{
		name: "Lena Fischer",
		email: "lena.fischer@example.com",
		order_number: "order_48120",
		amount: 21000,
		currency: "eur",
	},
	{
		name: "Mateo Rossi",
		email: "mateo.rossi@example.com",
		order_number: "order_77509",
		amount: 5620,
		currency: "eur",
	},
	{
		name: "Sofia Almeida",
		email: "sofia.almeida@example.com",
		order_number: "order_30942",
		amount: 12900,
		currency: "eur",
	},
	{
		name: "Daniel Novak",
		email: "daniel.novak@example.com",
		order_number: "order_85163",
		amount: 8495,
		currency: "eur",
	},
	{
		name: "Yuki Tanaka",
		email: "yuki.tanaka@example.com",
		order_number: "order_52718",
		amount: 4350,
		currency: "eur",
	},
];

/** The list goes one customer up in each turn, and rests for 2 seconds. */
const TURN = 2650;
const MOVE = 500;
const MOVING = 650;
const ARRIVED = MOVE + MOVING - 100;
const LOOP = TURN * CUSTOMERS.length;

/** A customer that many places below the middle. Two away can't be seen. */
const inList = (place: number) => ({
	transform: `translate(0, ${place * 100}%)`,
});
const inFocus = (place: number) => ({
	transform: `scale(${place ? 0.94 : 1})`,
	opacity: place ? 0.75 : 1,
});

const TRACKS = Object.fromEntries(
	CUSTOMERS.flatMap((_, index) => {
		const count = CUSTOMERS.length;
		const track = trackIn(LOOP);
		/** When the turn starts in which it gets to that place. */
		const turnTo = (place: number) =>
			((index - place - 1 + count) % count) * TURN;
		const moves = (look: (place: number) => Keyframe) =>
			[1, 0, -1, -2].map((place) => ({
				at: turnTo(place) + MOVE,
				for: MOVING,
				to: look(place),
				easing: SOFT,
			}));
		// The first is in the middle, and the last above it.
		const start = index === count - 1 ? -1 : Math.min(index, 2);
		const arrived = turnTo(0) + ARRIVED;
		// Back below the others, and waiting again.
		const again = (to: Keyframe) => ({
			at: turnTo(-2) + TURN - 50,
			for: 0,
			to,
		});
		const isDelivered = start <= 0;
		const ring = { transform: "scale(1)", opacity: 0 };
		return [
			[
				`place-${index}`,
				track(inList(start), [...moves(inList), again(inList(2))]),
			],
			[`focus-${index}`, track(inFocus(start), moves(inFocus))],
			[
				`waiting-${index}`,
				track(isDelivered ? hidden : shown, [
					{ at: arrived, for: OUT, to: hidden },
					again(shown),
				]),
			],
			[
				`delivered-${index}`,
				track(isDelivered ? shown : hidden, [
					{ at: arrived + WAIT, for: IN, to: shown },
					again(hidden),
				]),
			],
			[
				`pulse-${index}`,
				track(ring, [
					{ at: arrived + WAIT, for: 0, to: { ...ring, opacity: 0.4 } },
					{
						at: arrived + WAIT,
						for: 800,
						to: { transform: "scale(2.6)", opacity: 0 },
						easing: "ease-out",
					},
				]),
			],
		];
	}),
) as Record<string, Keyframe[]>;

/** A list without an end. Without motion it is the first of the list, and the
 * last one fades out, because there are more. */
function Customers() {
	const ref = useClock<HTMLUListElement>(TRACKS, LOOP, { pausesOnHover: true });
	return (
		<>
			<p className="heading text-2xl leading-tight text-balance lg:text-3xl">
				{outageTitle(OUTAGE)}
			</p>
			<ul
				ref={ref}
				className="mt-6 grid flex-1 grid-rows-3 overflow-hidden rounded-t-2xl bg-white px-4 py-px motion-safe:mask-y-from-75% motion-reduce:mask-b-from-60% sm:px-5 lg:px-7"
			>
				{CUSTOMERS.map((row, index) => (
					<li
						key={row.email}
						data-track={`place-${index}`}
						className="before:bg-line relative flex min-w-0 flex-col justify-center [grid-area:2/1] before:absolute before:inset-x-0 before:top-0 before:h-px motion-reduce:first:before:hidden"
						style={inList(index - 1)}
					>
						<div data-track={`focus-${index}`} className="py-5">
							<p className="flex justify-between gap-3 text-base font-medium md:text-xl">
								<span className="truncate">{row.name}</span>
								{money(row.amount, row.currency)}
							</p>
							<p className="text-soft mt-1 truncate text-base max-md:hidden">
								{row.order_number} · {row.email}
							</p>
							<p className="relative mt-1.5 text-sm *:flex *:items-center *:gap-2 md:mt-2.5 md:text-base md:*:gap-2.5">
								<span data-track={`delivered-${index}`}>
									<span className="relative">
										<span
											data-track={`pulse-${index}`}
											className="bg-blue absolute inset-0 rounded-full opacity-0"
										/>
										<Dot
											fill="delivered"
											className="relative block size-2 md:size-2.5"
										/>
									</span>
									Delivered
								</span>
								<span
									data-track={`waiting-${index}`}
									className="absolute inset-0 opacity-0"
								>
									<Dot fill="waiting" isDown className="size-2 md:size-2.5" />
									Waiting
								</span>
							</p>
						</div>
					</li>
				))}
			</ul>
		</>
	);
}

/** Both of the other drawings move once, in as long. */
const ONCE = 1700;
const trackOnce = trackIn(ONCE);
const appear = (at: number) =>
	trackOnce({ transform: "scale(0.3)", opacity: 0 }, [
		{
			at,
			for: 500,
			to: { transform: "scale(1)", opacity: 1 },
			easing: SOFT,
		},
	]);

const STORY = {
	down: appear(200),
	line: trackOnce({ transform: "scaleY(0)" }, [
		{
			at: 550,
			for: 600,
			to: { transform: "scaleY(1)" },
			easing: "ease-in-out",
		},
	]),
	back: appear(1100),
};

function DownAndBack() {
	const ref = useClock<HTMLDivElement>(STORY, ONCE, { once: true });
	return (
		<div
			ref={ref}
			className="flex flex-1 flex-col justify-center rounded-2xl bg-white px-5 py-5"
		>
			<Moment track="down" fill="failed" title="Down" at={OUTAGE.started_at} />
			<p className="text-soft relative my-1 ml-[5px] py-3 pl-[23px] text-sm">
				<span
					data-track="line"
					className="bg-line absolute inset-y-0 left-0 w-0.5 origin-top"
				/>
				{duration(OUTAGE.recovered_at - OUTAGE.started_at)}
			</p>
			<Moment
				track="back"
				fill="delivered"
				title="Back"
				at={OUTAGE.recovered_at}
			/>
		</div>
	);
}

function Moment(props: {
	track: string;
	fill: Fill;
	title: string;
	at: number;
}) {
	return (
		<p className="flex items-start gap-4">
			<span data-track={props.track} className="mt-[5px]">
				<Dot fill={props.fill} className="block size-3" />
			</span>
			<span className="flex flex-1 flex-wrap justify-between gap-x-3">
				<span className="font-medium">{props.title}</span>
				<span className="text-soft font-figures">{clock(props.at)}</span>
			</span>
		</p>
	);
}

const FILE = Object.fromEntries(
	[0, 1, 2, 3].map((index) => [
		`line-${index}`,
		trackOnce({ transform: "translate(0, 0.6em)", opacity: 0 }, [
			{
				at: 200 + index * 300,
				for: 500,
				to: { transform: "translate(0, 0)", opacity: 1 },
				easing: SOFT,
			},
		]),
	]),
);

/** The file you get, running out of the card. */
function List() {
	const ref = useClock<HTMLDivElement>(FILE, ONCE, { once: true });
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
			<div
				ref={ref}
				className="-mr-6 flex-1 rounded-l-2xl bg-white py-4 pl-5 whitespace-nowrap lg:-mr-7"
			>
				<p data-track="line-0" className="font-medium">
					outage-{OUTAGE.app}.csv
				</p>
				<div className="text-soft mt-2 space-y-1 text-sm">
					{lines.slice(0, 3).map((cells, index) => (
						<p key={cells[0]} data-track={`line-${index + 1}`}>
							{cells.map((cell) => `"${cell}"`).join(",")}
						</p>
					))}
				</div>
			</div>
			<span className="pill pill-cream pointer-events-none mt-3 self-start">
				Download the list
			</span>
		</>
	);
}
