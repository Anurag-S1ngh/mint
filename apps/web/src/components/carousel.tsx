import {
	type CSSProperties,
	type PointerEvent,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";

import { useInView, useReducedMotion } from "@/lib/motion";

const STAY = 4000;
/** The phone is in front before its story starts. */
const MOVE = 600;
/** How far a finger has to go, in pixels. */
const SWIPE = 45;

type Slide = { name: string; text: string; phone: ReactNode };

/** Three phones in a circle. The one in front tells its part of the story. */
export function Carousel({ slides }: { slides: Slide[] }) {
	const [ref, isInView] = useInView<HTMLDivElement>();
	const isReduced = useReducedMotion();
	const [{ front, last }, setPlace] = useState({ front: 0, last: 0 });
	const [isHovered, setIsHovered] = useState(false);
	const [isFocused, setIsFocused] = useState(false);
	/** Whoever picks a phone keeps it. */
	const [isStopped, setIsStopped] = useState(false);
	const [isDragging, setIsDragging] = useState(false);
	const [isPlayed, setIsPlayed] = useState(false);

	const show = (to: number) => {
		const next = (to + slides.length) % slides.length;
		if (next === front) return;
		setIsPlayed(false);
		setPlace({ front: next, last: front });
	};

	const isPaused = isHovered || isFocused || isDragging;
	const moves = isInView && !isPaused && !isStopped && !isReduced;
	// biome-ignore lint/correctness/useExhaustiveDependencies: each phone gets its full time
	useEffect(() => {
		if (!moves) return;
		const timer = setTimeout(() => show(front + 1), STAY);
		return () => clearTimeout(timer);
	}, [moves, front]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: again for each phone
	useEffect(() => {
		if (!isInView) return;
		const timer = setTimeout(() => setIsPlayed(true), MOVE);
		return () => clearTimeout(timer);
	}, [isInView, front]);

	const track = useRef<HTMLOListElement>(null);
	const start = useRef<{ x: number; y: number } | null>(null);
	const drag = (event: PointerEvent) => {
		if (!start.current || !track.current) return;
		const x = event.clientX - start.current.x;
		if (!isDragging) {
			if (Math.abs(x) < 8) return;
			// From here on, letting go is not a click.
			event.currentTarget.setPointerCapture(event.pointerId);
			setIsDragging(true);
		}
		// Not through React, so it stays under the finger.
		track.current.style.setProperty("--drag", `${x}px`);
	};
	const drop = (event: PointerEvent) => {
		if (!start.current) return;
		const x = event.clientX - start.current.x;
		start.current = null;
		if (!isDragging) return;
		track.current?.style.removeProperty("--drag");
		setIsDragging(false);
		if (event.type === "pointerup" && Math.abs(x) > SWIPE) {
			show(front - Math.sign(x));
		}
	};

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: it only waits while someone looks, the dots are the buttons
		<div
			ref={ref}
			// A finger never leaves, so only a mouse counts.
			onPointerEnter={(event) => setIsHovered(event.pointerType === "mouse")}
			onPointerLeave={() => setIsHovered(false)}
			onFocus={(event) => setIsFocused(event.target.matches(":focus-visible"))}
			onBlur={() => setIsFocused(false)}
		>
			<div
				className="bg-cream-light @container touch-pan-y overflow-hidden rounded-[20px] select-none [--em:min(4.2cqw,17px)] md:[--em:min(2.05cqw,15.5px)]"
				onPointerDown={(event) => {
					if (event.pointerType === "mouse") return;
					start.current = { x: event.clientX, y: event.clientY };
				}}
				onPointerMove={drag}
				onPointerUp={(event) => {
					// A click or a swipe. A scroll ends with a cancel.
					setIsStopped(true);
					drop(event);
				}}
				onPointerCancel={drop}
			>
				<ol
					ref={track}
					aria-hidden="true"
					data-dragging={isDragging || undefined}
					className="carousel relative h-[33.4em]"
				>
					{slides.map(({ name, phone }, index) => {
						const place = (index - front + slides.length) % slides.length;
						const isFront = place === 0;
						return (
							<li
								key={name}
								data-front={isFront}
								data-behind={!isFront && index !== last}
								// The one on the left was just in front, so it keeps its end.
								data-played={isFront ? isPlayed : place === slides.length - 1}
								className="top-[2.6em]"
								style={{ "--at": place === 1 ? 1 : -1 } as CSSProperties}
							>
								{phone}
								{/* Not see-through, or the phones behind would show. */}
								<button
									type="button"
									// The dots below do the same for a keyboard.
									tabIndex={-1}
									disabled={isFront}
									className="bg-cream-light absolute -inset-x-[0.2em] inset-y-0 cursor-pointer rounded-[2.9em] opacity-35 transition-opacity duration-700 disabled:pointer-events-none disabled:opacity-0"
									onClick={() => show(index)}
								/>
							</li>
						);
					})}
				</ol>
			</div>
			<div className="mt-6 flex flex-col items-center">
				{/* All in the same place, so the height never changes. The old one is
				gone before the new one comes. */}
				<ol className="grid text-center">
					{slides.map(({ name, text }, index) => (
						<li
							key={name}
							className={`col-start-1 row-start-1 transition-opacity ${index === front ? "delay-250 duration-300" : "opacity-0 duration-250"}`}
						>
							<h3 className="heading text-xl">{name}</h3>
							<p className="text-soft mx-auto mt-2 max-w-80 text-pretty">
								{text}
							</p>
						</li>
					))}
				</ol>
				<div className="mt-3 flex items-center">
					{slides.map(({ name }, index) => (
						<button
							key={name}
							type="button"
							aria-label={`Show ${name}`}
							aria-current={index === front}
							className="group flex size-11 items-center justify-center rounded-full"
							onClick={() => {
								setIsStopped(true);
								show(index);
							}}
						>
							<span className="bg-soft/35 group-hover:bg-soft group-aria-[current=true]:bg-blue size-2 rounded-full transition-colors duration-300" />
						</button>
					))}
				</div>
			</div>
		</div>
	);
}
