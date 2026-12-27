import { CircleAlert, CircleCheck } from "lucide-react";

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
import { Bar, Frame } from "./phone";

/** The oldest is first. */
const NOTES = [
	{
		title: "Orders is failing",
		text: "18 events are safe and waiting",
		time: "5:10",
	},
	{
		title: "Orders is still failing",
		text: "64 events are safe and waiting",
		time: "6:00",
	},
	{
		title: "Orders is back",
		text: "All 64 events were delivered",
		time: "6:12",
		isBack: true,
	},
];

/** When it all happens. The clock rolls, and a note drops in a moment later. */
const LOOP = 10_000;
const ROLLS = [1600, 3900, 6200];
const DROP = 150;
const SPRING_FOR = 650;
const GONE = 9000;
const AGAIN = GONE + 300;

/** The height of a note, and the space below it, in em. */
const NOTE = 4.5;
const GAP = 0.4;
/** Each older note is a bit smaller than the one above it. */
const SCALES = [1, 0.95, 0.9];

const track = trackIn(LOOP);

const place = (y: number, scale: number) => ({
	transform: `translate(0, ${y}em) scale(${scale})`,
});
/** Where a note is when so many newer ones are above it. */
const below = (newer: number) => {
	const above = SCALES.slice(0, newer);
	const y = above.reduce((sum, scale) => sum + NOTE * scale + GAP, 0);
	return place(y, SCALES[newer] ?? 1);
};

const digit = (opacity: number, y: number) => ({
	opacity,
	transform: `translate(0, ${y}em)`,
});
const COMING = digit(0, 0.2);
const HERE = digit(1, 0);
const LEFT = digit(0, -0.2);

/**
 * What each digit of the clock shows, and which roll brings it. After the last
 * one the first comes back.
 */
const HOUR = [
	{ value: 5, roll: 0 },
	{ value: 6, roll: 2 },
];
const TENS = [
	{ value: 0, roll: 0 },
	{ value: 1, roll: 1 },
	{ value: 0, roll: 2 },
	{ value: 1, roll: 3 },
];
const ONES = [
	{ value: 0, roll: 0 },
	{ value: 2, roll: 3 },
];
const rollAt = (roll: number) => ROLLS[roll - 1] ?? 0;

const turn = (degrees: number) => ({ transform: `rotate(${degrees}deg)` });
const SHAKE = [0.5, -0.4, 0.3, -0.15, 0];

/** Everything that moves. All of it runs on one clock, see `useClock`. */
const TRACKS: Record<string, Keyframe[]> = {
	shake: track(
		turn(0),
		SHAKE.map((degrees, index) => ({
			at: rollAt(1) + DROP + 100 + index * 60,
			for: 60,
			to: turn(degrees),
			easing: "ease-in-out",
		})),
	),
	// Gone before the first note drops in over it, and says the same.
	stopped: track(shown, [
		{ at: rollAt(1), for: OUT, to: hidden },
		{ at: AGAIN + WAIT + OUT, for: 300, to: shown },
	]),
};
for (const [name, digits] of Object.entries({ HOUR, TENS, ONES })) {
	for (const [index, { roll }] of digits.entries()) {
		const next = digits[index + 1];
		const goesAt = next ? rollAt(next.roll) : AGAIN;
		const comesAt = index ? rollAt(roll) : AGAIN;
		TRACKS[`${name}-${index}`] = track(index ? COMING : HERE, [
			{ at: goesAt, for: OUT + WAIT, to: LEFT, easing: "ease-in" },
			// It comes from below again, also the first one.
			...(index ? [] : [{ at: goesAt + OUT + WAIT, for: 0, to: COMING }]),
			{ at: comesAt + OUT, for: 450, to: HERE, easing: SOFT },
		]);
	}
}
for (const index of NOTES.keys()) {
	const cameAt = rollAt(index + 1) + DROP;
	TRACKS[`note-${index}`] = track(place(-1.8, 0.96), [
		{ at: cameAt, for: SPRING_FOR, to: below(0), easing: SOFT },
		// It makes room just before a newer one is there.
		...ROLLS.slice(index + 1).map((at, newer) => ({
			at: at + DROP - 80,
			for: SPRING_FOR,
			to: below(newer + 1),
			easing: SOFT,
		})),
	]);
	TRACKS[`seen-${index}`] = track(hidden, [
		{ at: cameAt, for: IN, to: shown },
		{ at: GONE, for: 300, to: hidden },
	]);
}

/**
 * The phone of someone whose app stops for an hour: three messages, and nothing
 * in between. Without motion it is the end of it, with all three.
 */
export function LockScreen() {
	const ref = useClock<HTMLDivElement>(TRACKS, LOOP);
	return (
		<div ref={ref}>
			<div data-track="shake">
				<Frame>
					<div className="grain bg-blue relative isolate h-full overflow-hidden rounded-[2.7em] bg-[radial-gradient(90%_45%_at_0%_30%,rgb(255_255_255/0.26),transparent),radial-gradient(90%_45%_at_100%_45%,rgb(255_255_255/0.2),transparent)] py-[1em] text-center whitespace-nowrap text-white">
						<div className="px-[1.45em]">
							<Bar />
						</div>
						<p className="mt-[0.6em] font-medium">Saturday, 26 December</p>
						<p className="font-figures flex justify-center text-[4.2em] leading-none font-semibold tracking-[-0.025em]">
							<Digits name="HOUR" digits={HOUR} />
							<span>:</span>
							<Digits name="TENS" digits={TENS} />
							<Digits name="ONES" digits={ONES} />
						</p>
						<p
							data-track="stopped"
							className="mt-[0.3em] text-[0.85em] font-medium opacity-0"
						>
							Orders stopped answering
						</p>
						<div className="relative mx-[0.8em] mt-[0.55em] text-left">
							{NOTES.map((note, index) => (
								<div
									key={note.title}
									data-track={`note-${index}`}
									className="absolute inset-x-0 top-0 origin-top"
									style={below(NOTES.length - 1 - index)}
								>
									<div data-track={`seen-${index}`}>
										<Note {...note} />
									</div>
								</div>
							))}
						</div>
					</div>
				</Frame>
			</div>
		</div>
	);
}

/** All that one digit ever shows, in one place. Only the last is there without
 * motion. */
function Digits(props: { name: string; digits: typeof HOUR }) {
	return (
		<span className="grid *:[grid-area:1/1]">
			{props.digits.map(({ value, roll }, index) => (
				<span
					key={roll}
					data-track={`${props.name}-${index}`}
					className={index < props.digits.length - 1 ? "opacity-0" : ""}
				>
					{value}
				</span>
			))}
		</span>
	);
}

function Note(props: (typeof NOTES)[number]) {
	const { title, text, time, isBack } = props;
	const Icon = isBack ? CircleCheck : CircleAlert;
	return (
		<div
			className="text-ink flex items-center gap-[0.6em] rounded-[1.3em] bg-white px-[0.8em] shadow-[0_0.3em_1em_rgb(23_23_23/0.14)]"
			style={{ height: `${NOTE}em` }}
		>
			{/* Its ring is as white as the note, so what is left is a round sign. */}
			<Icon
				strokeWidth={2.25}
				className={`-m-[0.1em] size-[2.6em] shrink-0 text-white ${isBack ? "fill-blue" : "fill-failed"}`}
			/>
			<div className="leading-[1.3]">
				<p className="text-night font-bold">{title}</p>
				<p className="text-soft text-[0.85em]">{text}</p>
				<p className="text-soft mt-[0.15em] text-[0.72em]">
					Mint in Slack · {time}
				</p>
			</div>
		</div>
	);
}
