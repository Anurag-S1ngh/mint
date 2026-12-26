import { useEffect, useRef } from "react";

import { useInView, useReducedMotion } from "./motion";

/**
 * Loops everything inside an element that has a `data-track`, with the keyframes
 * of that name. They all share one start, so they can't get out of step. While
 * the element or the page can't be seen they stop together, and then go on from
 * the same place.
 */
export function useClock<T extends Element>(
	tracks: Record<string, Keyframe[]>,
	duration: number,
) {
	const [ref, isInView] = useInView<T>();
	const isReduced = useReducedMotion();
	const animations = useRef<Animation[]>([]);
	const time = useRef(0);

	useEffect(() => {
		if (!ref.current || isReduced) return;
		const parts = ref.current.querySelectorAll<HTMLElement>("[data-track]");
		animations.current = [...parts].map((part) => {
			const animation = part.animate(tracks[part.dataset.track ?? ""] ?? [], {
				duration,
				iterations: Number.POSITIVE_INFINITY,
			});
			animation.pause();
			animation.currentTime = time.current;
			return animation;
		});
		return () => {
			for (const animation of animations.current) animation.cancel();
			animations.current = [];
		};
	}, [ref, isReduced, tracks, duration]);

	useEffect(() => {
		if (!isInView || isReduced) return;
		let startedAt: number | undefined;
		const now = () => Number(document.timeline.currentTime);
		const stop = () => {
			if (startedAt === undefined) return;
			time.current = (now() - startedAt) % duration;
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
	}, [isInView, isReduced, duration]);

	return ref;
}
