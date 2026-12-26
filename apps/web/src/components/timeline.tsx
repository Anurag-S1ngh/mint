import type { ReactNode } from "react";

import { duration, time } from "@/lib/format";
import { type Fill, look } from "./blocks";

export type Moment = {
	key: string;
	/** Left out for what is still to come. */
	at?: number;
	fill: Fill;
	isDown?: boolean;
	title: string;
	children?: ReactNode;
};

/** Shorter waits than this are clear from the times. */
const GAP = 60_000;

/** What happened, first to last, with the long waits in between written out. */
export function Timeline(props: { moments: Moment[]; exact?: boolean }) {
	const { moments, exact } = props;
	return (
		<ol>
			{moments.map(({ key, at, fill, isDown, title, children }, index) => {
				const next = moments[index + 1];
				const gap = at && next?.at ? next.at - at : 0;
				return (
					<li key={key} className="relative flex gap-4 pb-5 last:pb-0">
						{next && (
							<span
								aria-hidden="true"
								className="bg-cream-dark absolute top-6 bottom-0 left-[11px] w-0.5"
							/>
						)}
						<span
							aria-hidden="true"
							className={`mt-0.5 h-5 w-6 shrink-0 rounded-md border-2 ${look(fill, isDown ?? false)}`}
						/>
						<div className="min-w-0 flex-1">
							<p className="font-medium break-words">{title}</p>
							{at && <p className="text-soft text-sm">{time(at, exact)}</p>}
							{children}
							{gap >= GAP && (
								<p className="text-soft mt-5 text-sm">{duration(gap)} later</p>
							)}
						</div>
					</li>
				);
			})}
		</ol>
	);
}
