const LIMB = "#343433";

const limb = {
	fill: "none",
	stroke: LIMB,
	strokeWidth: 11,
	strokeLinecap: "round",
	strokeLinejoin: "round",
} as const;

type Mood = "happy" | "calm" | "worried";

/** Two eyes and a mouth, 0,0 in between the eyes. */
export function Face(props: { mood?: Mood; wide?: number; color?: string }) {
	const { mood = "happy", wide = 22, color = LIMB } = props;
	const line = { ...limb, stroke: color, strokeWidth: 4.5 };
	return (
		<>
			{mood === "calm" ? (
				<path
					{...line}
					d={`M${-wide - 8} -2q8 9 16 0M${wide - 8} -2q8 9 16 0`}
				/>
			) : (
				<g className="blink origin-center [transform-box:fill-box]">
					<ellipse cx={-wide} rx="6" ry="8" fill={color} />
					<ellipse cx={wide} rx="6" ry="8" fill={color} />
				</g>
			)}
			<path
				{...line}
				d={mood === "worried" ? "M-9 22q9 -9 18 0" : "M-10 15q10 11 20 0"}
			/>
		</>
	);
}

/** An event: a block that found its legs. */
export function Block(props: {
	mood?: Mood;
	color?: string;
	/** Its colour is dark, so its face is white. */
	onDark?: boolean;
}) {
	const { mood, color, onDark } = props;
	return (
		<>
			<path {...limb} d="M-34 52v34h-14M30 52v30l14 6" />
			<path {...limb} d="M-86 6q-22 6 -24 -20M86 10q18 10 26 -6" />
			<rect
				x="-90"
				y="-58"
				width="180"
				height="116"
				rx="30"
				fill={color ?? "#00b3ff"}
			/>
			<path
				d="M-66 -58h42l-50 116h-8q-8 -3 -8 -30z"
				fill="#fff"
				opacity=".22"
			/>
			<Face mood={mood} wide={26} color={onDark ? "#fff" : undefined} />
		</>
	);
}

/** One block on its own, to say at a glance how things are. */
export function Mascot({ mood, isDown }: { mood: Mood; isDown: boolean }) {
	return (
		<svg
			aria-hidden="true"
			viewBox="-120 -80 240 180"
			className="w-24 shrink-0 sm:w-44"
		>
			<g className="bob origin-center [transform-box:fill-box]">
				<Block mood={mood} color={isDown ? "var(--color-tomato)" : undefined} />
			</g>
		</svg>
	);
}
