import { ArrowDown, ArrowRight, ArrowUp, Check, RotateCw } from "lucide-react";

const ICONS = {
	arrow: ArrowRight,
	again: RotateCw,
	send: ArrowUp,
	save: ArrowDown,
	tick: Check,
};

/** Next to words that say the same. */
export function Icon({ name }: { name: keyof typeof ICONS }) {
	const Drawing = ICONS[name];
	return (
		<Drawing
			aria-hidden="true"
			strokeWidth={2.5}
			className="-ml-1 size-4 shrink-0"
		/>
	);
}
