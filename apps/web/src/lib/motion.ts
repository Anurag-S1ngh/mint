import { useEffect, useRef, useState, useSyncExternalStore } from "react";

/** Whether an element was seen yet. */
export function useSeen<T extends Element>() {
	const ref = useRef<T>(null);
	const [seen, setSeen] = useState(false);
	useEffect(() => {
		if (!ref.current) return;
		const observer = new IntersectionObserver(
			([entry]) => {
				if (!entry?.isIntersecting) return;
				setSeen(true);
				observer.disconnect();
			},
			// A little early, so a quick scroll never meets an empty card.
			{ rootMargin: "0px 0px 15% 0px" },
		);
		observer.observe(ref.current);
		return () => observer.disconnect();
	}, []);
	return { ref, "data-seen": seen };
}

/** Whether an element is on the screen right now. */
export function useInView<T extends Element>() {
	const ref = useRef<T>(null);
	const [isInView, setIsInView] = useState(false);
	useEffect(() => {
		if (!ref.current) return;
		const observer = new IntersectionObserver(
			([entry]) => setIsInView(entry?.isIntersecting ?? false),
			{ threshold: 0.35 },
		);
		observer.observe(ref.current);
		return () => observer.disconnect();
	}, []);
	return [ref, isInView] as const;
}

const REDUCED = "(prefers-reduced-motion: reduce)";

/** Whether the visitor asked their device for less motion. */
export const useReducedMotion = () =>
	useSyncExternalStore(
		(onChange) => {
			const query = window.matchMedia(REDUCED);
			query.addEventListener("change", onChange);
			return () => query.removeEventListener("change", onChange);
		},
		() => window.matchMedia(REDUCED).matches,
	);
