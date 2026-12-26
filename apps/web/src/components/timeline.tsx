import type { ReactNode } from "react";

import { duration, time } from "@/lib/format";
import { Dot, type Fill } from "./bars";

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
					<li key={key} className="relative flex gap-3 pb-6 last:pb-0">
						{next && (
							<span
								aria-hidden="true"
								className="bg-cream-dark absolute top-[21px] -bottom-px left-[5px] w-0.5"
							/>
						)}
						<Dot fill={fill} isDown={isDown} className="mt-[5px] size-3" />
						<div className="min-w-0 flex-1">
							<p className="font-medium break-words">{title}</p>
							{at && (
								<p className="text-soft mt-1 text-sm">{time(at, exact)}</p>
							)}
							{children && (
								<div className="mt-1.5 space-y-1.5 empty:hidden">
									{children}
								</div>
							)}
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
