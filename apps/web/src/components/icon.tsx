import {
	ArrowDown,
	ArrowRight,
	ArrowUp,
	Check,
	Pause,
	Play,
	RotateCw,
	Search,
} from "lucide-react";

const ICONS = {
	arrow: ArrowRight,
	search: Search,
	again: RotateCw,
	send: ArrowUp,
	save: ArrowDown,
	tick: Check,
	pause: Pause,
	play: Play,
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

/** A tick in a disc. */
export function Tick({ className }: { className: string }) {
	return (
		<span
			aria-hidden="true"
			className={`flex shrink-0 items-center justify-center rounded-full ${className}`}
		>
			<Check strokeWidth={3.5} className="size-[62%]" />
		</span>
	);
}
