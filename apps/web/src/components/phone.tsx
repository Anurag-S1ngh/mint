import { ChevronLeft, Menu } from "lucide-react";
import type { ReactNode } from "react";

import { OUTAGE } from "@/lib/recorded";
import { type Fill, look } from "./bars";

/**
 * A phone with any screen. All its sizes are in em, so it grows and shrinks with
 * its card. A wide card sets --em to show more of it.
 */
export function Frame({ children }: { children: ReactNode }) {
	return (
		<div className="relative h-[40em] w-[19.5em] shrink-0 leading-[1.45] text-[length:var(--em,3.6cqw)]">
			<span className="bg-night absolute top-[7em] -left-[0.12em] h-[1.6em] w-[1em] rounded-[0.2em]" />
			<span className="bg-night absolute top-[10em] -left-[0.12em] h-[3em] w-[1em] rounded-[0.2em]" />
			<span className="bg-night absolute top-[11em] -right-[0.12em] h-[4.6em] w-[1em] rounded-[0.2em]" />
			<div className="bg-night relative h-full rounded-[2.9em] p-[0.2em] shadow-[0_1.2em_3em_rgb(52_52_51/0.14)]">
				{children}
			</div>
		</div>
	);
}

/** A page of a sandbox, on a phone. */
export function Phone(props: {
	at: number;
	title: string;
	children: ReactNode;
}) {
	return (
		<Frame>
			<div className="text-ink h-full rounded-[2.7em] bg-white px-[1.45em] py-[1em]">
				<Bar at={props.at} />
				<p className="mt-[0.85em] flex items-center font-medium">
					<span className="heading flex flex-1 items-center text-[1.25em] font-bold">
						<ChevronLeft
							strokeWidth={2.5}
							className="text-soft -ml-[0.2em] size-[1em]"
						/>
						Mint
					</span>
					<span className="bg-cream flex size-[2.5em] items-center justify-center rounded-full">
						<Menu strokeWidth={2.25} className="size-[1.2em]" />
					</span>
				</p>
				<p className="heading mt-[0.89em] text-[1.65em] leading-[1.15] text-balance">
					{props.title}
				</p>
				{props.children}
			</div>
		</Frame>
	);
}

/** A cream part of the page. */
export function Panel({ children }: { children: ReactNode }) {
	return (
		<div className="bg-cream mt-[1.2em] rounded-[1.3em] p-[1.1em]">
			{children}
		</div>
	);
}

/** 20 to a row, as wide as on a real phone. */
export function PhoneBars({ fill, isDown }: { fill: Fill; isDown: boolean }) {
	return (
		<div className="grid grid-cols-[repeat(20,minmax(0,1fr))]">
			{Array.from({ length: OUTAGE.events }, (_, index) => (
				<span
					// biome-ignore lint/suspicious/noArrayIndexKey: they are all the same
					key={index}
					className="h-[2.4em] px-[0.07em]"
				>
					<span className={`block rounded-[0.2em] ${look(fill, isDown)}`} />
				</span>
			))}
		</div>
	);
}

/** The top of the phone, in the colour of its text. A locked one has no time
 * here. */
export function Bar({ at }: { at?: number }) {
	return (
		<div className="flex items-center justify-between px-[0.8em] font-semibold">
			<span className="w-[4em]">
				{at !== undefined &&
					new Date(at).toLocaleTimeString(undefined, {
						hour: "numeric",
						minute: "2-digit",
						hourCycle: "h23",
					})}
			</span>
			<span className="bg-night h-[1.5em] w-[5em] rounded-full" />
			<span className="flex w-[4em] items-end justify-end gap-[0.15em]">
				{[0.35, 0.5, 0.65, 0.8].map((height) => (
					<span
						key={height}
						className="w-[0.2em] rounded-full bg-current"
						style={{ height: `${height}em` }}
					/>
				))}
				<span className="ml-[0.3em] h-[0.8em] w-[1.6em] rounded-[0.25em] bg-current" />
			</span>
		</div>
	);
}
