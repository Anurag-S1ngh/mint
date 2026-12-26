import { Check, Search } from "lucide-react";
import type { ReactNode } from "react";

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
import { money } from "@/lib/format";
import { OUTAGE, ROWS } from "@/lib/recorded";
import { Phone } from "./phone";

const [GRACE, MINJUN, , PRIYA] = ROWS;
/** The newest is first, as in the app. */
const OTHERS = [
	{ row: PRIYA, initials: "PN", shade: "bg-blue-dark" },
	{
		row: MINJUN,
		initials: "김",
		shade: "bg-[color-mix(in_srgb,var(--color-blue)_78%,white)]",
	},
];
const LETTERS = [..."grace"];
const FAILED = [1, 2, 3];

/** When it all happens. */
const LOOP = 8000;
const TYPE = 450;
const LETTER = 160;
const FOUND = 1350;
const OPEN = 1850;
const PRESS = 3050;
const SENT = 4150;
const CLOSE = 6400;
const BACK = 6800;
/** By now the card is a row again, and nothing in it can be seen. */
const CLOSED = 7600;

/** The height of a row, and of the card it opens into, in em. */
const ROW = 3.3;
const CARD = ROW * 3;

const track = trackIn(LOOP);
const down = (by: number) => ({ transform: `translate(0, ${by}em)` });
const size = (scale: number) => ({ transform: `scale(${scale})` });

/** Not there, then there, then gone again. */
const between = (from: number, to: number, start = hidden, end = shown) =>
	track(start, [
		{ at: from, for: IN, to: end },
		{ at: to, for: OUT, to: start },
	]);

const typed = (index: number) => TYPE + index * LETTER;

/** Everything that moves. All of it runs on one clock, see `useClock`. */
const TRACKS: Record<string, Keyframe[]> = {
	placeholder: track(shown, [
		{ at: typed(0), for: 0, to: hidden },
		{ at: CLOSE + OUT + WAIT, for: IN, to: shown },
	]),
	"caret-start": track(hidden, [
		{ at: TYPE - 300, for: 0, to: shown },
		{ at: typed(0), for: 0, to: hidden },
	]),
	others: track(shown, [
		{ at: FOUND, for: 250, to: hidden },
		{ at: BACK + 150, for: 400, to: shown },
	]),
	grace: track(down(ROW * 2), [
		{ at: FOUND, for: 600, to: down(0), easing: SOFT },
		{ at: BACK, for: 600, to: down(ROW * 2), easing: SOFT },
	]),
	paper: track(hidden, [
		{ at: FOUND, for: 250, to: shown },
		{ at: BACK + 250, for: 350, to: hidden },
	]),
	shadow: track(hidden, [
		{ at: OPEN + 100, for: 400, to: shown },
		{ at: CLOSE, for: 150, to: hidden },
	]),
	// The edge goes down and its content as far up, so only the edge moves.
	edge: track(down(ROW - CARD), [
		{ at: OPEN, for: 650, to: down(0), easing: SOFT },
		{ at: CLOSE, for: 550, to: down(ROW - CARD), easing: SOFT },
	]),
	content: track(down(CARD - ROW), [
		{ at: OPEN, for: 650, to: down(0), easing: SOFT },
		{ at: CLOSE, for: 550, to: down(CARD - ROW), easing: SOFT },
	]),
	order: between(OPEN, CLOSE + OUT, shown, hidden),
	email: between(OPEN + OUT, CLOSE),
	tries: between(OPEN + 200, CLOSE),
	button: between(OPEN + 320, CLOSE),
	press: track(size(1), [
		{ at: PRESS, for: 130, to: size(0.95), easing: "ease-out" },
		{ at: PRESS + 130, for: 450, to: size(1), easing: SOFT },
	]),
	send: track(shown, [
		{ at: PRESS + 130, for: OUT, to: hidden },
		{ at: CLOSED, for: 0, to: shown },
	]),
	ring: between(PRESS + 130 + WAIT, SENT - OUT),
	spin: [
		{ transform: "rotate(0turn)" },
		{ transform: `rotate(${LOOP / 800}turn)` },
	],
	// The new circle, the pill and the button all change at the same moment.
	delivered: track(hidden, [
		{ at: SENT, for: IN, to: shown },
		{ at: CLOSED, for: 0, to: hidden },
	]),
	failed: track(shown, [
		{ at: SENT + IN, for: 0, to: hidden },
		{ at: CLOSED, for: 0, to: shown },
	]),
	// One word goes before the other comes, or both could be read at once.
	"failed-word": track(shown, [
		{ at: SENT, for: OUT, to: hidden },
		{ at: CLOSED, for: 0, to: shown },
	]),
	"delivered-word": track(hidden, [
		{ at: SENT + WAIT, for: IN, to: shown },
		{ at: CLOSED, for: 0, to: hidden },
	]),
	grow: track(size(0.4), [
		{ at: SENT, for: 500, to: size(1), easing: SOFT },
		{ at: CLOSED, for: 0, to: size(0.4) },
	]),
};
for (const index of LETTERS.keys()) {
	const isLast = index === LETTERS.length - 1;
	TRACKS[`letter-${index}`] = track(hidden, [
		{ at: typed(index), for: 0, to: shown },
		{ at: CLOSE, for: OUT, to: hidden },
	]);
	TRACKS[`caret-${index}`] = track(hidden, [
		{ at: typed(index), for: 0, to: shown },
		{ at: isLast ? OPEN : typed(index + 1), for: 0, to: hidden },
	]);
}

/**
 * Someone looks for Grace, and sends her order again. Without motion it is the
 * end of it: what was typed, and the order delivered.
 */
export function Finder() {
	const ref = useClock<HTMLDivElement>(TRACKS, LOOP);
	return (
		<Phone title="Events" at={OUTAGE.settled_at}>
			<div ref={ref} className="whitespace-nowrap">
				<p className="mt-[1em] flex items-center gap-[0.6em] rounded-full border border-[#8a8785] px-[1.1em] py-[0.6em]">
					<Search
						strokeWidth={2.5}
						className="text-soft size-[1.1em] shrink-0"
					/>
					<span className="relative">
						<span
							data-track="placeholder"
							className="text-soft absolute left-0 opacity-0"
						>
							Customer, email, order
						</span>
						<Caret name="caret-start" className="left-0" />
						{LETTERS.map((letter, index) => (
							<span
								key={letter}
								data-track={`letter-${index}`}
								className="relative inline-block"
							>
								{letter}
								<Caret name={`caret-${index}`} className="left-full" />
							</span>
						))}
					</span>
				</p>
				<div className="bg-cream mt-[1em] rounded-[1.3em] p-[0.45em]">
					<div className="relative" style={{ height: `${CARD}em` }}>
						<div data-track="others" className="opacity-0">
							{OTHERS.map(
								({ row, ...look }) =>
									row && (
										<div key={row.id} className="border-line -mb-px border-b">
											<Row {...look} row={row}>
												{row.order_number}
											</Row>
										</div>
									),
							)}
						</div>
						<div data-track="grace" className="absolute inset-0">
							<Opened />
							{GRACE && (
								<div className="absolute inset-x-0 top-0">
									<Row row={GRACE} initials="GO" shade="bg-blue">
										<span data-track="order" className="absolute opacity-0">
											{GRACE.order_number}
										</span>
										<span data-track="email">{GRACE.email}</span>
									</Row>
								</div>
							)}
						</div>
					</div>
				</div>
			</div>
		</Phone>
	);
}

function Caret(props: { name: string; className: string }) {
	return (
		<span
			data-track={props.name}
			className={`bg-blue absolute top-[0.15em] h-[1.15em] w-[0.12em] rounded-full opacity-0 ${props.className}`}
		/>
	);
}

/** `children` is the line below the name. */
function Row(props: {
	row: (typeof ROWS)[number];
	initials: string;
	shade: string;
	children: ReactNode;
}) {
	const { name, amount, currency } = props.row;
	return (
		<div
			className="flex items-center gap-[0.65em] px-[0.8em]"
			style={{ height: `${ROW}em` }}
		>
			<span
				className={`grid size-[2.2em] shrink-0 place-items-center rounded-full font-semibold text-white ${props.shade}`}
			>
				<span className="text-[0.8em]">{props.initials}</span>
			</span>
			<span className="min-w-0 flex-1 leading-[1.3]">
				<span className="flex justify-between gap-[0.6em] font-medium">
					<span>{name}</span>
					{money(amount, currency)}
				</span>
				<span className="text-soft relative block text-[0.8em]">
					{props.children}
				</span>
			</span>
		</div>
	);
}

/** The white card behind Grace's row, and what is in it below the row. */
function Opened() {
	const corners = "rounded-[1em]";
	return (
		<>
			<div
				data-track="shadow"
				className={`absolute inset-0 shadow-[0_0.2em_0.9em_rgb(52_52_51/0.06)] ${corners}`}
			/>
			{/* Goes on above the card, for when the spring goes too far. */}
			<div
				data-track="edge"
				className={`absolute inset-x-0 -top-[2em] bottom-0 overflow-hidden ${corners}`}
			>
				<div data-track="content" className="absolute inset-x-0 top-[2em]">
					<div
						data-track="paper"
						className={`absolute inset-x-0 top-0 bg-white ${corners}`}
						style={{ height: `${CARD + 2}em` }}
					/>
					<div
						className="relative flex flex-col justify-between px-[0.8em] pt-[0.45em] pb-[0.8em]"
						style={{ height: `${CARD - ROW}em`, marginTop: `${ROW}em` }}
					>
						<div
							data-track="tries"
							className="flex items-center justify-between"
						>
							<span className="flex gap-[0.35em] *:size-[0.8em] *:rounded-full">
								{FAILED.map((number) => (
									<span key={number} className="bg-down-light" />
								))}
								<span data-track="delivered">
									<span
										data-track="grow"
										className="bg-blue block size-full rounded-full"
									/>
								</span>
							</span>
							<span className="grid text-center text-[0.85em] leading-[1.8] font-medium *:rounded-full *:px-[0.8em] *:[grid-area:1/1]">
								<span
									data-track="failed"
									className="bg-down-light text-night opacity-0"
								>
									<span data-track="failed-word">Failed</span>
								</span>
								<span
									data-track="delivered"
									className="text-blue-dark bg-[color-mix(in_srgb,var(--color-blue-light)_45%,white)]"
								>
									<span data-track="delivered-word">Delivered</span>
								</span>
							</span>
						</div>
						<div data-track="button">
							<div
								data-track="press"
								className="bg-blue grid h-[2.5em] place-items-center rounded-full font-semibold text-white *:[grid-area:1/1]"
							>
								<span data-track="send" className="opacity-0">
									Send again
								</span>
								<span data-track="ring" className="size-[1.2em] opacity-0">
									<span
										data-track="spin"
										className="block size-full rounded-full border-[0.16em] border-white/35 border-t-white"
									/>
								</span>
								<span
									data-track="delivered"
									className="flex items-center gap-[0.4em]"
								>
									<Check strokeWidth={3} className="size-[1.1em]" />
									Sent
								</span>
							</div>
						</div>
					</div>
				</div>
			</div>
		</>
	);
}
