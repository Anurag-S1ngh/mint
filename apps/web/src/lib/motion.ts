import { useLocation } from "@tanstack/react-router";
import type Lenis from "lenis";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * Whether an element was seen yet. By itself a little early, so a quick scroll
 * never meets an empty card. `margin` moves the edges of the screen for it.
 */
export function useSeen<T extends Element>(margin = "0px 0px 15% 0px") {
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
			{ rootMargin: margin },
		);
		observer.observe(ref.current);
		return () => observer.disconnect();
	}, [margin]);
	return { ref, "data-seen": seen };
}

/** Whether that much of an element is on the screen right now. */
export function useInView<T extends Element>(threshold = 0.35) {
	const ref = useRef<T>(null);
	const [isInView, setIsInView] = useState(false);
	useEffect(() => {
		if (!ref.current) return;
		const observer = new IntersectionObserver(
			([entry]) => setIsInView(entry?.isIntersecting ?? false),
			{ threshold },
		);
		observer.observe(ref.current);
		return () => observer.disconnect();
	}, [threshold]);
	return [ref, isInView] as const;
}

const REDUCED = "(prefers-reduced-motion: reduce)";

export const isReducedMotion = () => window.matchMedia(REDUCED).matches;

/** The page took so long to get here that nobody should wait for it to move. */
export const isLate = performance.now() > 3000;

/** Whether the visitor asked their device for less motion. */
export const useReducedMotion = () =>
	useSyncExternalStore((onChange) => {
		const query = window.matchMedia(REDUCED);
		query.addEventListener("change", onChange);
		return () => query.removeEventListener("change", onChange);
	}, isReducedMotion);

/** Whether another tab is in front of this one. */
export const usePageHidden = () =>
	useSyncExternalStore(
		(onChange) => {
			document.addEventListener("visibilitychange", onChange);
			return () => document.removeEventListener("visibilitychange", onChange);
		},
		() => document.hidden,
	);

/**
 * A wheel moves the page smoothly instead of in steps. Only for a mouse or a
 * trackpad: a touch screen does it by itself.
 */
export function useSmoothScroll() {
	const isReduced = useReducedMotion();
	useEffect(() => {
		const hasMouse = window.matchMedia("(hover: hover) and (pointer: fine)");
		if (isReduced || !hasMouse.matches) return;
		let lenis: Lenis | undefined;
		let isGone = false;
		import("lenis").then(
			({ default: Lenis }) => {
				if (!isGone) lenis = new Lenis({ autoRaf: true, lerp: 0.18 });
			},
			// Then it scrolls the way the browser does.
			() => {},
		);
		// Links, keys and the back button move the page themselves. What is left of
		// the last turn of the wheel must not pull against them.
		const settle = () => {
			if (lenis?.isScrolling === "smooth") {
				lenis.scrollTo(lenis.actualScroll, { immediate: true });
			}
		};
		const moves = ["click", "keydown", "popstate"] as const;
		for (const name of moves) window.addEventListener(name, settle, true);
		return () => {
			isGone = true;
			for (const name of moves) window.removeEventListener(name, settle, true);
			lenis?.destroy();
		};
	}, [isReduced]);
}

/**
 * Takes someone to the control that the end of the address names, and marks it
 * until they go on. Again each time they follow such a link.
 */
export function usePointed(isReady: boolean) {
	const hash = useLocation({ select: (at) => at.hash });
	const visit = useLocation({ select: (at) => at.state.__TSR_key });
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new visit points again
	useEffect(() => {
		const control = isReady && hash && document.getElementById(hash);
		if (!control) return;
		// A radio button itself can't be seen, only its label.
		(control.closest("label") ?? control).scrollIntoView({
			block: "center",
			behavior: isReducedMotion() ? "instant" : "smooth",
		});
		control.focus({ preventScroll: true });
		control.dataset.pointed = "";
		const forget = () => delete control.dataset.pointed;
		const moves = ["blur", "click"] as const;
		for (const name of moves) control.addEventListener(name, forget);
		return () => {
			forget();
			for (const name of moves) control.removeEventListener(name, forget);
		};
	}, [isReady, hash, visit]);
}
