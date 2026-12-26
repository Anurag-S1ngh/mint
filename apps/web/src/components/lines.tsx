import { Fragment, useLayoutEffect, useRef, useState } from "react";

import { isReducedMotion } from "@/lib/motion";

/**
 * Text that comes up line by line, once. Where its lines break is up to the
 * browser, so each word finds out its line. Afterwards it is plain text again.
 */
export function Lines({ children }: { children: string }) {
	const [isDone, setIsDone] = useState(isReducedMotion);
	const text = useRef<HTMLSpanElement>(null);
	useLayoutEffect(() => {
		let line = -1;
		let top = Number.NEGATIVE_INFINITY;
		for (const word of text.current?.children ?? []) {
			if (!(word instanceof HTMLElement)) continue;
			if (word.offsetTop > top) line++;
			top = word.offsetTop;
			word.style.setProperty("--line", String(line));
		}
	}, []);
	if (isDone) return children;
	const words = children.split(" ");
	return (
		<span
			ref={text}
			onAnimationEnd={({ target }) => {
				if (target === text.current?.lastElementChild) setIsDone(true);
			}}
		>
			{words.map((word, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: they never move
				<Fragment key={index}>
					{index > 0 && " "}
					<span className="coming inline-block">{word}</span>
				</Fragment>
			))}
		</span>
	);
}
