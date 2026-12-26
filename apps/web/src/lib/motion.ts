import { type PointerEvent, useEffect, useRef, useState } from "react";

/** Whether an element was seen yet, and whether it is on the screen now. */
export function useSeen<T extends Element>() {
	const ref = useRef<T>(null);
	const [seen, setSeen] = useState(false);
	const [near, setNear] = useState(false);
	useEffect(() => {
		if (!ref.current) return;
		const observer = new IntersectionObserver(
			([entry]) => {
				const isNear = entry?.isIntersecting ?? false;
				setNear(isNear);
				if (isNear) setSeen(true);
			},
			// A little early, so a quick scroll never meets an empty card.
			{ rootMargin: "0px 0px 15% 0px" },
		);
		observer.observe(ref.current);
		return () => observer.disconnect();
	}, []);
	return { ref, "data-seen": seen, "data-near": near };
}

/** The most a card leans, in degrees. */
const LEAN = 5;

/** For a card that leans toward the pointer. A finger has nothing to lean to. */
export const lean = {
	onPointerMove(event: PointerEvent<HTMLElement>) {
		if (event.pointerType !== "mouse") return;
		if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		const card = event.currentTarget;
		const box = card.getBoundingClientRect();
		const x = (event.clientX - box.left) / box.width - 0.5;
		const y = (event.clientY - box.top) / box.height - 0.5;
		card.style.transform = `perspective(900px) rotateX(${-y * LEAN}deg) rotateY(${x * LEAN}deg)`;
	},
	onPointerLeave(event: PointerEvent<HTMLElement>) {
		event.currentTarget.style.transform = "";
	},
};

/** How long one of them stays, in milliseconds. */
const STAY = 2800;

/**
 * Goes round a few things while `isOn`, until someone picks one. `turn` only
 * grows, so a wheel never has to spin back.
 */
export function useTurns(things: number, isOn: boolean) {
	const [turn, setTurn] = useState(0);
	const [picked, setPicked] = useState(false);
	useEffect(() => {
		if (!isOn || picked) return;
		if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		const timer = setInterval(() => setTurn((now) => now + 1), STAY);
		return () => clearInterval(timer);
	}, [isOn, picked]);
	const pick = (thing: number) => {
		setPicked(true);
		setTurn((now) => now + ((thing - (now % things) + things) % things));
	};
	return { turn, pick };
}
