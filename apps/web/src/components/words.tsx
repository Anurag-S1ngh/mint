import {
	type CSSProperties,
	Fragment,
	useLayoutEffect,
	useRef,
	useState,
} from "react";

import { isLate, isReducedMotion } from "@/lib/motion";

/**
 * The heading of the first screen. It comes up word by word, and lights up once
 * when the first wave behind it passes. Each word finds out where it is, to
 * know when that will be. Afterwards it is plain text again.
 */
export function Words({ children }: { children: string }) {
	const [isDone, setIsDone] = useState(() => isLate || isReducedMotion());
	const text = useRef<HTMLSpanElement>(null);
	const lit = useRef(0);
	useLayoutEffect(() => {
		for (const word of text.current?.children ?? []) {
			if (!(word instanceof HTMLElement)) continue;
			const screen = word.offsetParent;
			const slat = screen?.querySelector<HTMLElement>(".slats > *");
			if (!screen || !slat) continue;
			const middle = word.offsetLeft + word.offsetWidth / 2;
			const down = word.offsetTop + word.offsetHeight / 2;
			word.style.setProperty(
				"--place",
				String(Math.floor(middle / slat.offsetWidth)),
			);
			word.style.setProperty("--down", String(down / screen.clientHeight));
		}
	}, []);
	if (isDone) return children;
	const words = children.split(" ");
	return (
		<span
			ref={text}
			onAnimationEnd={({ animationName }) => {
				if (animationName === "glinting") lit.current++;
				if (lit.current === words.length) setIsDone(true);
			}}
		>
			{words.map((word, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: they never move
				<Fragment key={index}>
					{index > 0 && " "}
					<span
						data-word={word}
						className="word"
						style={{ "--index": index } as CSSProperties}
					>
						<span>{word}</span>
					</span>
				</Fragment>
			))}
		</span>
	);
}
