import { Check, ShoppingBag, X } from "lucide-react";
import type { ReactNode } from "react";

import { useClock } from "@/lib/clock";

/** Made up. The one without a name is fake. */
const EVENTS = [
	{ name: "Grace Okafor", initials: "GO", amount: "€317.50" },
	{ name: "Daniel Novak", initials: "DN", amount: "€129.00" },
	{ amount: "€84.95" },
	{ name: "Priya Raman", initials: "PR", amount: "€56.20" },
	{ name: "Lena Fischer", initials: "LF", amount: "€210.00" },
];

/** Each event has as long, and these happen that far into its time. */
const TURN = 3000;
const VERDICT = 1250;
const LEAVE = 2300;
const NEXT = 2400;
const LOOP = TURN * EVENTS.length;

/** On the badge and the pill alike: the new comes while the last bit of the old
 * goes. */
const OUT = 100;
const WAIT = 50;
const IN = 180;

/** How far the halves of the pill are from its middle, for each of its words. */
const WIDTHS = { checking: 2.5, real: 0.3, fake: 1.7 };

/** Goes a little too far, then settles. Not every browser knows such a curve. */
const SPRING =
	"linear(0, 0.036 3.3%, 0.133 6.9%, 0.523 17.4%, 0.697 22.8%, 0.839 28.5%, 0.941 34.6%, 1.006 41.3%, 1.036 48.6%, 1.039 56.4%, 1.008 78.2%, 1)";
const SOFT = globalThis.CSS?.supports("animation-timing-function", SPRING)
	? SPRING
	: "cubic-bezier(0.2, 0.9, 0.3, 1)";

type Change = { at: number; for: number; to: Keyframe; easing?: string };

/** What something looks like through the loop. It ends the way it starts. */
function track(start: Keyframe, changes: Change[]): Keyframe[] {
	let now = start;
	const frames: Keyframe[] = [{ ...now, offset: 0 }];
	const inOrder = changes.toSorted((a, b) => a.at - b.at);
	for (const { at, for: length, to, easing = "ease" } of inOrder) {
		frames.push({ ...now, offset: at / LOOP, easing });
		frames.push({ ...to, offset: (at + length) / LOOP });
		now = to;
	}
	return [...frames, { ...now, offset: 1 }];
}

const shown = { opacity: 1 };
const hidden = { opacity: 0 };
const turns = EVENTS.map((event, index) => ({
	start: index * TURN,
	word: event.name ? ("real" as const) : ("fake" as const),
}));

/** A card in the stack: 0 is in front, the last can't be seen yet. */
const inStack = (place: number) => ({
	transform: `translate(0, ${place * 0.8}em) scale(${1 - place * 0.08})`,
	opacity: [1, 0.75, 0.45, 0][place] ?? 0,
});

/** When the turn of a card starts. */
const startOf = (index: number) => (index % EVENTS.length) * TURN;

/** By now the card that was in front has left and can't be seen. */
const GONE = LEAVE + 560;

function cardTrack(index: number) {
	const comesForward = [3, 2, 1].map((place) => ({
		at: startOf(index - place + EVENTS.length) + NEXT,
		for: TURN - NEXT,
		to: inStack(place - 1),
		easing: SOFT,
	}));
	const start = index * TURN;
	const move = (at: number, length: number, x: number, y: number) => ({
		at: start + at,
		for: length,
		to: { transform: `translate(${x}em, ${y}em) scale(1)`, opacity: 1 },
		easing: "ease-in-out",
	});
	const isReal = EVENTS[index]?.name;
	const up = isReal ? -1 : 1;
	const shake = [
		move(VERDICT + 200, 120, -0.45, 0),
		move(VERDICT + 320, 150, 0.35, 0),
		move(VERDICT + 470, 130, -0.15, 0),
		move(VERDICT + 600, 120, 0, 0),
	];
	return track(inStack(Math.min(index, 3)), [
		...comesForward,
		...(isReal ? [] : shake),
		{ ...move(LEAVE, 300, 0, up * 4), easing: "ease-in" },
		{
			at: start + LEAVE + 300,
			for: 250,
			to: { transform: `translate(0em, ${up * 7}em) scale(1)`, opacity: 0 },
			easing: "ease-out",
		},
		{ at: start + GONE, for: 0, to: inStack(3) },
	]);
}

/** Which card covers which. The one that left goes below all others. */
const orderTrack = (index: number) =>
	track(
		{ zIndex: EVENTS.length - index },
		turns.map(({ start }, turn) => ({
			at: start,
			for: 0,
			to: {
				zIndex:
					EVENTS.length - ((index - turn + EVENTS.length) % EVENTS.length),
			},
		})),
	);

const halfTrack = (side: number) => {
	const at = (word: keyof typeof WIDTHS) => ({
		transform: `translate(${side * WIDTHS[word]}em, 0)`,
	});
	return track(
		at("checking"),
		turns.flatMap(({ start, word }) => [
			{ at: start + VERDICT, for: 600, to: at(word), easing: SOFT },
			{ at: start + NEXT, for: 600, to: at("checking"), easing: SOFT },
		]),
	);
};

const verdictTrack = (word: "real" | "fake") =>
	track(
		hidden,
		turns
			.filter((turn) => turn.word === word)
			.flatMap(({ start }) => [
				{ at: start + VERDICT + WAIT, for: IN, to: shown },
				{ at: start + NEXT, for: 200, to: hidden },
			]),
	);

/** Everything that moves. All of it runs on one clock, see `useClock`. */
const TRACKS: Record<string, Keyframe[]> = {
	left: halfTrack(-1),
	right: halfTrack(1),
	real: verdictTrack("real"),
	fake: verdictTrack("fake"),
	checking: track(
		shown,
		turns.flatMap(({ start }) => [
			{ at: start + VERDICT, for: OUT, to: hidden },
			// Once the pill is wide enough for it.
			{ at: start + NEXT + 200, for: 250, to: shown },
		]),
	),
	mark: track(
		{ transform: "scale(0.4)" },
		turns.flatMap(({ start }) => [
			{
				at: start + VERDICT,
				for: 500,
				to: { transform: "scale(1)" },
				easing: SOFT,
			},
			// By now no mark can be seen.
			{
				at: start + TURN - 100,
				for: 100,
				to: { transform: "scale(0.4)" },
			},
		]),
	),
	spin: [
		{ transform: "rotate(0turn)" },
		{ transform: `rotate(${LOOP / 1000}turn)` },
	],
};
for (const index of EVENTS.keys()) {
	const start = index * TURN;
	const before = startOf(index - 1 + EVENTS.length);
	TRACKS[`order-${index}`] = orderTrack(index);
	TRACKS[`card-${index}`] = cardTrack(index);
	TRACKS[`details-${index}`] = track(index ? hidden : shown, [
		{ at: start + GONE, for: 0, to: hidden },
		{ at: before + NEXT, for: 350, to: shown },
	]);
	TRACKS[`spinner-${index}`] = track(shown, [
		{ at: start + VERDICT, for: OUT, to: hidden },
		{ at: start + GONE, for: 0, to: shown },
	]);
	TRACKS[`verdict-${index}`] = track(hidden, [
		{ at: start + VERDICT + WAIT, for: IN, to: shown },
		{ at: start + GONE, for: 0, to: hidden },
	]);
}

/**
 * A stack of events. The first is checked, then it goes up when it is real and
 * drops when it is fake, and the next one comes forward. Without motion it is
 * the first event, found to be real.
 */
export function Verdicts() {
	const ref = useClock<HTMLDivElement>(TRACKS, LOOP);
	return (
		<div
			ref={ref}
			className="mt-0! flex size-full flex-col items-center justify-center gap-[calc(1.6em+7cqw)] whitespace-nowrap text-(length:--em)"
		>
			<div className="isolate grid">
				{EVENTS.map((event, index) => (
					<div
						key={event.amount}
						data-track={`order-${index}`}
						className="[grid-area:1/1]"
						style={{ zIndex: EVENTS.length - index }}
					>
						<div
							data-track={`card-${index}`}
							className="w-[86cqw] origin-bottom rounded-[2em] bg-white shadow-[0_0.9em_2.8em_rgb(52_52_51/0.08)] md:w-[74cqw]"
							style={inStack(Math.min(index, 3))}
						>
							<div
								data-track={`details-${index}`}
								className="flex items-center gap-[1em] py-[1.1em] pr-[1.5em] pl-[1.4em]"
								style={index ? hidden : shown}
							>
								<Details event={event} index={index} />
							</div>
						</div>
					</div>
				))}
			</div>
			<Pill />
		</div>
	);
}

function Details(props: { event: (typeof EVENTS)[number]; index: number }) {
	const { name, initials, amount } = props.event;
	return (
		<>
			<div
				className={`relative grid size-[4em] shrink-0 place-items-center rounded-full font-semibold text-white ${name ? "bg-blue" : "bg-soft"}`}
			>
				<span className="text-[1.2em]">{initials ?? "?"}</span>
				<span className="absolute -top-[0.55em] -left-[0.6em] size-[1.95em] rounded-full bg-white p-[0.17em]">
					<span className="relative block size-full">
						<span
							data-track={`spinner-${props.index}`}
							className="absolute inset-0 p-[0.05em] opacity-0"
						>
							<Spinner />
						</span>
						<span
							data-track={`verdict-${props.index}`}
							className={`absolute inset-0 rounded-full p-[0.24em] ${name ? "bg-blue" : "bg-failed"}`}
						>
							<Mark isReal={Boolean(name)} />
						</span>
					</span>
				</span>
			</div>
			<div className="min-w-0 flex-1">
				{name ? (
					<p className="text-blue flex items-center gap-[0.35em] text-[0.95em] font-medium">
						<ShoppingBag strokeWidth={2.5} className="size-[1em]" />
						Order paid
					</p>
				) : (
					<p className="text-soft text-[0.95em] font-medium">
						Says it's from Stripe
					</p>
				)}
				<p className="flex items-baseline justify-between">
					<span className="text-night text-[1.4em] font-bold tracking-[-0.01em]">
						{name ?? "Unknown sender"}
					</span>
					<span className="text-soft text-[1.15em] font-medium">{amount}</span>
				</p>
			</div>
		</>
	);
}

function Pill() {
	return (
		<div className="relative h-[3em] w-0 text-[1.4em] font-semibold">
			<Fill colour="bg-[color-mix(in_srgb,var(--color-blue-light)_45%,white)]" />
			<div data-track="real" className="absolute inset-0">
				<Fill colour="bg-blue" />
			</div>
			<div data-track="fake" className="absolute inset-0 opacity-0">
				<Fill colour="bg-down-light" />
			</div>
			<Half side="left">
				<span
					data-track="checking"
					className="absolute top-[0.9em] left-[1.1em] size-[1.2em] opacity-0"
				>
					<Spinner />
				</span>
				<span
					data-track="real"
					className="absolute top-[0.9em] left-[1.1em] size-[1.2em] text-white"
				>
					<Mark isReal />
				</span>
				<span
					data-track="fake"
					className="text-night absolute top-[0.9em] left-[1.1em] size-[1.2em] opacity-0"
				>
					<Mark isReal={false} />
				</span>
			</Half>
			<Words track="checking" className="text-blue-dark opacity-0">
				Checking signature
			</Words>
			<Words track="real" className="text-white">
				Real event
			</Words>
			<Words track="fake" className="text-night opacity-0">
				Fake event, held
			</Words>
		</div>
	);
}

/** One colour of the pill: two halves that overlap and move apart, so it gets
 * wider without being stretched. */
function Fill({ colour }: { colour: string }) {
	return (
		<>
			<Half side="left" className={colour} />
			<Half side="right" className={colour} />
		</>
	);
}

/** As wide as the smallest pill, so the round ends never show inside it. */
function Half(props: {
	side: "left" | "right";
	className?: string;
	children?: ReactNode;
}) {
	const sign = props.side === "left" ? -1 : 1;
	return (
		<div
			data-track={props.side}
			className={`absolute inset-y-0 -left-[4.3em] w-[8.6em] rounded-full ${props.className ?? ""}`}
			style={{ transform: `translate(${sign * WIDTHS.real}em, 0)` }}
		>
			{props.children}
		</div>
	);
}

/** In the middle of what the icon leaves free. */
function Words(props: {
	track: string;
	className: string;
	children: ReactNode;
}) {
	return (
		<p
			data-track={props.track}
			className={`absolute top-[0.75em] left-[0.8em] -translate-x-1/2 ${props.className}`}
		>
			{props.children}
		</p>
	);
}

function Spinner() {
	return (
		<span
			data-track="spin"
			className="border-blue/25 border-t-blue block size-full rounded-full border-[0.16em]"
		/>
	);
}

function Mark({ isReal }: { isReal: boolean }) {
	const Drawing = isReal ? Check : X;
	return (
		<span data-track="mark" className="block size-full">
			<Drawing strokeWidth={isReal ? 3 : 3.2} className="size-full" />
		</span>
	);
}
