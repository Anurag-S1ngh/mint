import { ArrowDownToLine, Check, FileText } from "lucide-react";
import { type CSSProperties, memo, type ReactNode } from "react";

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
import { OrderPaid, Spinner } from "./verdicts";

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

/** How often each of them was tried, the last time with success. */
const TRIES = [4, 2, 5, 3, 4, 5, 2, 3, 5];

/** Of our blue. As many that the first and the last differ too. */
const SHADES = [
	"bg-blue",
	"bg-[color-mix(in_srgb,var(--color-blue-dark)_85%,black)]",
	"bg-[color-mix(in_srgb,var(--color-blue)_78%,white)]",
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
	opacity: [1, 0.75, 0][Math.abs(place)] ?? 0,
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
			// All that changes in a card is in this one layer.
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
						to: { transform: "scale(2.4)", opacity: 0 },
						easing: "ease-out",
					},
				]),
			],
		];
	}),
) as Record<string, Keyframe[]>;

TRACKS.spin = [
	{ transform: "rotate(0turn)" },
	{ transform: `rotate(${Math.round(LOOP / 1000)}turn)` },
];
const initials = (name: string) =>
	name
		.split(" ")
		.map((word) => word[0])
		.join("");

/** A list without an end. Without motion it is the first of the list, and the
 * last one fades out, because there are more. */
function Customers() {
	const ref = useClock<HTMLUListElement>(TRACKS, LOOP);
	return (
		<>
			<p className="heading text-2xl leading-tight text-balance lg:text-3xl">
				{outageTitle(OUTAGE)}
			</p>
			<ul
				ref={ref}
				className="fading [container-type:inline-size] -mx-6 mt-6 grid h-68 flex-none overflow-hidden px-6 md:h-auto md:min-h-98 md:flex-1 lg:-mx-7 lg:px-7"
			>
				<Cards />
			</ul>
		</>
	);
}

/** Apart from the list, which React draws again whenever it stops or goes on.
 * Nothing changes in here, and it would be felt while scrolling. */
const Cards = memo(() => (
	<>
		{CUSTOMERS.map((row, index) => (
			<li
				key={row.email}
				data-track={`place-${index}`}
				className="min-w-0 self-start py-1 [grid-area:1/1] motion-safe:self-center md:py-1.5"
				style={inList(index)}
			>
				<div
					data-track={`focus-${index}`}
					className="relative rounded-2xl bg-white text-[clamp(0.8rem,5.5cqw,1rem)] whitespace-nowrap shadow-[0_0.375rem_1.5rem_rgb(52_52_51/0.08)] md:rounded-3xl md:text-lg"
				>
					<Customer index={index} isDelivered={false} />
					<div
						data-track={`delivered-${index}`}
						className="absolute inset-0 rounded-[inherit] bg-white"
					>
						<Customer index={index} isDelivered />
					</div>
				</div>
			</li>
		))}
	</>
));

/** What is in a card, before or after. Both lie on each other, so they have to
 * be as large. */
function Customer(props: { index: number; isDelivered: boolean }) {
	const { index, isDelivered } = props;
	const row = CUSTOMERS[index];
	if (!row) return null;
	return (
		<div className="p-[0.75em] md:p-[0.85em]">
			<div className="flex items-center gap-[0.65em] md:gap-[0.9em] md:px-[0.3em]">
				<Avatar
					name={row.name}
					className={
						isDelivered
							? `text-white ${SHADES[index % SHADES.length]}`
							: "bg-down-light text-night"
					}
				>
					{isDelivered ? (
						<span className="bg-blue block size-full rounded-full p-[0.18em]">
							<Check strokeWidth={3.5} className="size-full" />
						</span>
					) : (
						<Spinner />
					)}
				</Avatar>
				<div className="grid min-w-0 flex-1 grid-cols-[1fr_auto] gap-x-[0.4em]">
					<div className="text-[0.85em] leading-[1.35]">
						<OrderPaid />
					</div>
					<div className="row-span-2 flex flex-col items-end justify-between self-center md:row-span-3 md:gap-[0.2em]">
						<span className="text-night leading-[1.35] font-bold md:text-[1.15em]">
							{money(row.amount, row.currency)}
						</span>
						<span
							className={`min-w-[5.7em] rounded-full text-center text-[0.72em] leading-[1.7] font-medium md:text-[0.78em] ${isDelivered ? "text-blue-dark bg-[color-mix(in_srgb,var(--color-blue-light)_45%,white)]" : "bg-down-light text-night"}`}
						>
							{isDelivered ? "Delivered" : "Waiting"}
						</span>
					</div>
					<p className="text-night truncate text-[1.05em] leading-[1.35] font-bold tracking-[-0.01em] md:text-[1.25em]">
						{row.name}
					</p>
					<p className="text-soft truncate text-[0.8em] leading-[1.4] max-md:col-span-2">
						{row.email}
					</p>
				</div>
			</div>
			<Tries index={index} isDelivered={isDelivered} />
		</div>
	);
}

/** With a small badge on its edge. */
function Avatar(props: {
	name: string;
	className: string;
	children: ReactNode;
}) {
	return (
		<div
			className={`relative grid size-[2.6em] shrink-0 place-items-center rounded-full font-semibold md:size-[3.2em] ${props.className}`}
		>
			<span className="md:text-[1.1em]">{initials(props.name)}</span>
			<span className="absolute -top-[0.45em] -left-[0.5em] size-[1.35em] rounded-full bg-white p-[0.14em] md:size-[1.5em]">
				{props.children}
			</span>
		</div>
	);
}

/** A circle for each try. The last is the next one, or the one that arrived. */
function Tries(props: { index: number; isDelivered: boolean }) {
	const { index, isDelivered } = props;
	const tries = TRIES[index] ?? 2;
	const failed = tries - 1;
	const soFar = failed === 1 ? "Tried once" : `Tried ${failed} times`;
	return (
		<div className="bg-cream mt-[0.6em] flex items-center justify-between rounded-[0.7em] px-[0.75em] py-[0.3em]">
			<span className="flex gap-[0.3em] *:size-2 *:rounded-full md:*:size-2.5">
				{Array.from({ length: failed }, (_, number) => (
					<span key={number} className="bg-down-light" />
				))}
				{isDelivered ? (
					<span className="bg-blue relative">
						<span
							data-track={`pulse-${index}`}
							className="bg-blue absolute inset-0 rounded-full opacity-0"
						/>
					</span>
				) : (
					<span className="border-soft/60 border-[1.5px]" />
				)}
			</span>
			<span className="text-soft text-[0.78em] leading-[1.5]">
				{isDelivered ? `Arrived on try ${tries}` : soFar}
			</span>
		</div>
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

/** The rows of the file come one by one, and then it is downloaded. */
const DOWNLOADED = 1200;
const FILE = {
	...Object.fromEntries(
		[0, 1, 2].map((index) => [
			`row-${index}`,
			trackOnce({ transform: "translate(0, 0.6em)", opacity: 0 }, [
				{
					at: 200 + index * 250,
					for: 500,
					to: { transform: "translate(0, 0)", opacity: 1 },
					easing: SOFT,
				},
			]),
		]),
	),
	arrow: trackOnce(shown, [{ at: DOWNLOADED, for: OUT, to: hidden }]),
	tick: trackOnce({ transform: "scale(0.3)", opacity: 0 }, [
		{
			at: DOWNLOADED + WAIT,
			for: ONCE - DOWNLOADED - WAIT,
			to: { transform: "scale(1)", opacity: 1 },
			easing: SOFT,
		},
	]),
};

/** The file you get. Its text is as large as the card has room for. */
function List() {
	const ref = useClock<HTMLDivElement>(FILE, ONCE, { once: true });
	return (
		<div className="[container-type:inline-size] flex min-h-[186.5px] flex-1 flex-col sm:min-h-[182.5px]">
			<div
				ref={ref}
				data-file
				className="flex flex-1 flex-col rounded-2xl bg-white px-[0.85em] pt-[0.9em] text-[clamp(0.65rem,5.8cqw,0.8125rem)] whitespace-nowrap shadow-[0_0.375rem_1.5rem_rgb(52_52_51/0.08)]"
			>
				<div className="flex items-center gap-[0.6em]">
					<FileText
						strokeWidth={1.75}
						className="text-blue size-[1.7em] shrink-0"
					/>
					<div className="min-w-0 flex-1 leading-[1.4]">
						<p className="text-night truncate text-[1.08em] font-bold tracking-[-0.01em]">
							outage-{OUTAGE.app}.csv
						</p>
						<p className="text-soft text-[0.92em]">
							{CUSTOMERS.length} customers
						</p>
					</div>
					<span className="bg-blue grid size-[2.3em] shrink-0 place-items-center rounded-full text-white *:size-[1.15em] *:[grid-area:1/1]">
						<ArrowDownToLine data-track="arrow" strokeWidth={2.5} />
						<Check data-track="tick" strokeWidth={3} className="opacity-0" />
					</span>
				</div>
				<div className="mt-[0.5em] grid flex-1 grid-cols-[1fr_auto_auto] grid-rows-[auto_repeat(3,1fr)] gap-x-[clamp(0.4rem,3.4cqw,1.25rem)] *:col-span-3 *:grid *:grid-cols-subgrid *:items-center">
					<div className="text-soft border-line border-b py-[0.25em] text-[0.92em]">
						<span>Customer</span>
						<span>Order</span>
						<span className="text-right">Amount</span>
					</div>
					{CUSTOMERS.slice(0, 3).map((row, index) => (
						<div
							key={row.email}
							data-track={`row-${index}`}
							data-row
							// There are more, so the last one fades out.
							className="border-line text-[0.95em] last:[mask-image:linear-gradient(#000_15%,transparent_85%)] nth-[n+3]:border-t"
						>
							<span className="text-night truncate font-medium">
								{row.name}
							</span>
							<span className="text-soft">
								{row.order_number.replace("order_", "")}
							</span>
							<span className="text-night text-right font-medium">
								{money(row.amount, row.currency)}
							</span>
						</div>
					))}
				</div>
			</div>
		</div>
	);
}
