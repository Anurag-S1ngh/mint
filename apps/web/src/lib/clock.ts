import { useEffect, useRef, useState } from "react";

import { useInView, useReducedMotion } from "./motion";

/** Goes a little too far, then settles. Not every browser knows such a curve. */
const SPRING =
	"linear(0, 0.036 3.3%, 0.133 6.9%, 0.523 17.4%, 0.697 22.8%, 0.839 28.5%, 0.941 34.6%, 1.006 41.3%, 1.036 48.6%, 1.039 56.4%, 1.008 78.2%, 1)";
export const SOFT = globalThis.CSS?.supports(
	"animation-timing-function",
	SPRING,
)
	? SPRING
	: "cubic-bezier(0.2, 0.9, 0.3, 1)";

/** Two words in one place: the new comes while the last bit of the old goes. */
export const OUT = 100;
export const WAIT = 50;
export const IN = 180;

export const shown = { opacity: 1 };
export const hidden = { opacity: 0 };

type Change = { at: number; for: number; to: Keyframe; easing?: string };

/** Makes the keyframes of something that changes in that much time. */
export const trackIn =
	(duration: number) =>
	(start: Keyframe, changes: Change[]): Keyframe[] => {
		let now = start;
		const frames: Keyframe[] = [{ ...now, offset: 0 }];
		const inOrder = changes.toSorted((a, b) => a.at - b.at);
		for (const { at, for: length, to, easing = "ease" } of inOrder) {
			frames.push({ ...now, offset: at / duration, easing });
			frames.push({ ...to, offset: (at + length) / duration });
			now = to;
		}
		return [...frames, { ...now, offset: 1 }];
	};

/**
 * Moves everything inside an element that has a `data-track`, with the keyframes
 * of that name, over and over or `once`. They all share one start, so they can't get out of step. While
 * the element or the page can't be seen they stop together, and then go on from
 * the same place.
 */
export function useClock<T extends Element>(
	tracks: Record<string, Keyframe[]>,
	duration: number,
	options: { once?: boolean; pausesOnHover?: boolean } = {},
) {
	const { once = false, pausesOnHover = false } = options;
	// What moves only once waits until it can be watched.
	const [ref, isInView] = useInView<T>(once ? 0.75 : undefined);
	const [isHovered, setIsHovered] = useState(false);
	const isReduced = useReducedMotion();
	const animations = useRef<Animation[]>([]);
	const time = useRef(0);

	useEffect(() => {
		if (!ref.current || isReduced) return;
		const parts = ref.current.querySelectorAll<HTMLElement>("[data-track]");
		animations.current = [...parts].map((part) => {
			const animation = part.animate(tracks[part.dataset.track ?? ""] ?? [], {
				duration,
				iterations: once ? 1 : Number.POSITIVE_INFINITY,
				fill: "both",
			});
			animation.pause();
			animation.currentTime = time.current;
			return animation;
		});
		return () => {
			for (const animation of animations.current) animation.cancel();
			animations.current = [];
		};
	}, [ref, isReduced, tracks, duration, once]);

	useEffect(() => {
		const element = ref.current;
		if (!element || !pausesOnHover) return;
		// A finger doesn't hover, but it would never be seen to leave.
		const enter = (event: Event) =>
			setIsHovered((event as PointerEvent).pointerType !== "touch");
		const leave = () => setIsHovered(false);
		element.addEventListener("pointerenter", enter);
		element.addEventListener("pointerleave", leave);
		return () => {
			element.removeEventListener("pointerenter", enter);
			element.removeEventListener("pointerleave", leave);
		};
	}, [ref, pausesOnHover]);

	useEffect(() => {
		if (!isInView || isHovered || isReduced) return;
		let startedAt: number | undefined;
		const now = () => Number(document.timeline.currentTime);
		const stop = () => {
			if (startedAt === undefined) return;
			const passed = now() - startedAt;
			time.current = once ? Math.min(passed, duration) : passed % duration;
			startedAt = undefined;
			for (const animation of animations.current) {
				animation.pause();
				animation.currentTime = time.current;
			}
		};
		const update = () => {
			if (document.hidden) return stop();
			if (startedAt !== undefined) return;
			startedAt = now() - time.current;
			for (const animation of animations.current) {
				animation.startTime = startedAt;
			}
		};
		update();
		document.addEventListener("visibilitychange", update);
		return () => {
			document.removeEventListener("visibilitychange", update);
			stop();
		};
	}, [isInView, isHovered, isReduced, duration, once]);

	return ref;
}
