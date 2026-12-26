import type { Fill } from "@/components/bars";

export type Bar = { id: string; fill: Fill; isDown: boolean };

/**
 * A row of bars, and how it turns blue when an app is back. Then the first event
 * arrives alone and the others right after it. So the row waits for the next
 * look, unless all are there, and what was delivered turns blue from left to right.
 * What waits turns orange the same way when an app goes down.
 */
export type Wave<One extends Bar> = {
	/** What is drawn. */
	shown: One[];
	/** What we know. The same, except while the row waits. */
	latest: One[];
	/** When a bar gets the colour it has now, in milliseconds. The others: at once. */
	turns: ReadonlyMap<string, number>;
	/** When a bar that came later drops in. Those from the start are just there. */
	enters: ReadonlyMap<string, number>;
	/** Those that waited for an app that is back, and still do. */
	left: ReadonlySet<string>;
	isHeld: boolean;
};

/** The last bar starts to turn after this long at the most. */
export const LONGEST = 1000;
const STEP = 100;

/** The same for new bars. They are what someone waits for, so quicker. */
export const LONGEST_ENTER = 300;
const STEP_ENTER = 35;

export const still = <One extends Bar>(bars: One[]): Wave<One> => ({
	shown: bars,
	latest: bars,
	turns: new Map(),
	enters: new Map(),
	left: new Set(),
	isHeld: false,
});

/** One after the other, but all of them within `longest`. */
function inTurn(bars: Bar[], step: number, longest: number) {
	const apart = Math.min(step, longest / Math.max(1, bars.length - 1));
	return bars.map(({ id }, place) => [id, place * apart] as const);
}

const isWaiting = (bar: Bar) => bar.fill === "waiting";

/** An app that was down is back or about to be, and more is still to arrive. */
function isComingBack(before: Bar[], now: Bar[]) {
	const waited = new Set(
		before.filter((bar) => isWaiting(bar) && bar.isDown).map((bar) => bar.id),
	);
	const theirs = now.filter((bar) => waited.has(bar.id));
	return (
		theirs.some(isWaiting) &&
		theirs.some((bar) => bar.fill === "delivered" || !bar.isDown)
	);
}

/** New bars came in. `canHold` is false for who wants no movement. */
export function follow<One extends Bar>(
	wave: Wave<One>,
	bars: One[],
	canHold: boolean,
): Wave<One> {
	if (wave.latest === bars) return wave;
	const next = { ...wave, latest: bars };
	if (wave.isHeld) return next;
	if (canHold && isComingBack(wave.shown, bars))
		return { ...next, isHeld: true };
	return show(next);
}

/** Draws what we know, one bar after the other where an event has arrived. */
export function show<One extends Bar>(wave: Wave<One>): Wave<One> {
	const { shown, latest } = wave;
	const waited = new Set([
		...wave.left,
		...shown.filter((bar) => isWaiting(bar) && bar.isDown).map((bar) => bar.id),
	]);
	const arrived = latest.filter(
		(bar) => bar.fill === "delivered" && waited.has(bar.id),
	);
	const before = new Map(shown.map((bar) => [bar.id, bar]));
	const isNew = (bar: Bar) => !before.has(bar.id);
	const wentDown = latest.filter((bar) => {
		const old = before.get(bar.id);
		return old && isWaiting(old) && !old.isDown && isWaiting(bar) && bar.isDown;
	});
	// Whatever changed since then does so at once, or has a new turn below.
	const unchanged = latest.filter((bar) => {
		const old = before.get(bar.id);
		return (
			old?.fill === bar.fill && (old.isDown === bar.isDown || !isWaiting(bar))
		);
	});
	return {
		shown: latest,
		latest,
		turns: new Map([
			...unchanged.flatMap(({ id }) => {
				const turn = wave.turns.get(id);
				return turn === undefined ? [] : [[id, turn] as const];
			}),
			...inTurn(arrived, STEP, LONGEST),
			...inTurn(wentDown, STEP, LONGEST),
		]),
		enters: new Map([
			...wave.enters,
			...inTurn(latest.filter(isNew), STEP_ENTER, LONGEST_ENTER),
		]),
		left: new Set(
			latest
				.filter((bar) => isWaiting(bar) && !bar.isDown && waited.has(bar.id))
				.map((bar) => bar.id),
		),
		isHeld: false,
	};
}
