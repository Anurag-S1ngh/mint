const PATHS = {
	arrow: "M5 12h13M12.5 6l6 6l-6 6",
	search: "M16.5 16.5L21 21M18 11a7 7 0 1 1 -14 0a7 7 0 0 1 14 0z",
	again: "M19 8.5A8 8 0 1 0 20 13M20 4v5h-5",
	send: "M12 19V5M6 11l6 -6l6 6",
	save: "M12 5v14M6 13l6 6l6 -6",
	tick: "M5 13l5 5l9 -11",
};

/** Next to words that say the same. */
export function Icon({ name }: { name: keyof typeof PATHS }) {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 24 24"
			className="-ml-1 size-4 shrink-0 fill-none stroke-current"
			strokeWidth="2.75"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<path d={PATHS[name]} />
		</svg>
	);
}

/** A tick in a disc. */
export function Tick({ className }: { className: string }) {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 24 24"
			className={className}
			strokeWidth="2.75"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<circle cx="12" cy="12" r="12" stroke="none" />
			<path d="M7.5 12.5l3 3l6 -6.5" fill="none" />
		</svg>
	);
}
