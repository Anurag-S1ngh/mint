import { type CSSProperties, Fragment, useState } from "react";

import { isLate, isReducedMotion } from "@/lib/motion";

/**
 * The heading of the first screen. It comes up word by word. Afterwards it is
 * plain text again.
 */
export function Words({ children }: { children: string }) {
	const [isDone, setIsDone] = useState(() => isLate || isReducedMotion());
	if (isDone) return children;
	const words = children.split(" ");
	return (
		<span
			onAnimationEnd={({ target, currentTarget }) => {
				if (target === currentTarget.lastElementChild) setIsDone(true);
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
