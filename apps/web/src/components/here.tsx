import { useLayoutEffect, useRef } from "react";

import { isReducedMotion } from "@/lib/motion";

/** Where the pill just was. Only known while it goes from one link to the next. */
let from: { left: number; width: number } | null = null;

/** The white pill behind the link of this page. It slides there from the last one. */
export function Here() {
	const pill = useRef<HTMLSpanElement>(null);
	useLayoutEffect(() => {
		const link = pill.current?.parentElement;
		if (!pill.current || !link) return;
		if (from && !isReducedMotion()) {
			pill.current.animate(
				{
					translate: [`${from.left - link.offsetLeft}px 0`, "0 0"],
					width: [`${from.width}px`, `${link.offsetWidth}px`],
				},
				{ duration: 300, easing: "cubic-bezier(0.3, 0.8, 0.3, 1)" },
			);
		}
		return () => {
			from = { left: link.offsetLeft, width: link.offsetWidth };
			// The next link takes it over at once, or there is none.
			queueMicrotask(() => {
				from = null;
			});
		};
	}, []);
	return (
		<span
			ref={pill}
			aria-hidden="true"
			className="absolute inset-0 -z-1 rounded-full bg-white"
		/>
	);
}
