import type { StatusPart } from "@/lib/status";
import { type Fill, fillFor } from "./bars";

/** What became of an event, in a colour. One pill, or one per app when they differ. */
export type Pill = { id: string; text: string; fill: Fill; isDown: boolean };

export const pillsOf = (parts: StatusPart[], downApps: Set<string>): Pill[] =>
	parts.map(({ text, deliveries: [first, ...others] }) => ({
		id: first?.app ?? "",
		text,
		fill: first ? fillFor(first.status) : "unsent",
		isDown: [first, ...others].some((one) => one && downApps.has(one.app)),
	}));

/** The colours of the bars, with the text that is easiest to read on each. */
export function look({ fill, isDown }: Pick<Pill, "fill" | "isDown">) {
	if (fill === "delivered") return "bg-blue-light/40 text-blue-dark";
	if (fill === "failed") return "bg-failed text-night";
	if (fill === "unsent") return "bg-soft/35 text-night";
	return `text-night ${isDown ? "bg-down-light" : "bg-blue-light"}`;
}

export function Pills({ pills }: { pills: Pill[] }) {
	return (
		<div className="mt-0.5 flex flex-wrap gap-1.5 @4xl:mt-0 @4xl:flex-col @4xl:items-start">
			{pills.map((pill) => (
				<p
					key={pill.id}
					className={`max-w-full rounded-[13px] px-2.5 py-[3px] text-sm font-medium break-words ${look(pill)}`}
				>
					{pill.text}
				</p>
			))}
		</div>
	);
}
