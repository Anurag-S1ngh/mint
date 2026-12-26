import type { CSSProperties } from "react";

/** Text whose digits roll to their new value when it changes. */
export function Roll({ children }: { children: string }) {
	return children.split(/(\d+)/).map((part, index) =>
		/^\d+$/.test(part) ? (
			// biome-ignore lint/suspicious/noArrayIndexKey: its place is what it is
			<span key={index} className="whitespace-nowrap">
				{[...part].map((digit, place) => (
					<span
						// Counted from the right, so ones stay ones as it grows.
						key={part.length - place}
						className="digit"
						style={{ "--digit": digit } as CSSProperties}
					>
						{digit}
					</span>
				))}
			</span>
		) : (
			part
		),
	);
}
