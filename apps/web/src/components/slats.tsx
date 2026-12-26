import type { CSSProperties } from "react";

/** As many as ever fit next to each other. */
const SLATS = Array.from({ length: 10 }, (_, index) => index);

/** The light behind the slats of the first screen. The slats rise one by one,
 * and then a wave of light goes over them now and again. */
export function Slats() {
	return (
		<div aria-hidden="true" className="slats">
			{SLATS.map((index) => (
				<span key={index} style={{ "--place": index } as CSSProperties}>
					<span />
				</span>
			))}
		</div>
	);
}
