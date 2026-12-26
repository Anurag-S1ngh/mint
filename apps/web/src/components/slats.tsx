import type { CSSProperties } from "react";

/** As many as ever fit next to each other. */
const SLATS = Array.from({ length: 10 }, (_, index) => index);

/** The light behind the slats of the first screen. The slats rise one by one. */
export function Slats(props: {
	/** Nobody sees it: then the light stops drifting. */
	isCovered: boolean;
}) {
	return (
		<div aria-hidden="true" className="slats" data-resting={props.isCovered}>
			{SLATS.map((index) => (
				<span key={index} style={{ "--place": index } as CSSProperties} />
			))}
		</div>
	);
}
