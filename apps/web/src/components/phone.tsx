import { ChevronLeft } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { type Fill, look } from "./bars";

const PAGES = ["Now", "Events", "Outages"];

/**
 * A page of a sandbox, on a phone. All its sizes are in em, so it grows and
 * shrinks with its card. A wide card sets --em to show more of it.
 */
export function Phone(props: {
	at: number;
	/** The one of the menu that is open. */
	page?: string;
	title: string;
	children: ReactNode;
}) {
	return (
		<div className="relative mt-[7cqw] h-[40em] w-[19.5em] shrink-0 leading-[1.45] text-[length:var(--em,3.6cqw)]">
			<span className="bg-night absolute top-[7em] -left-[0.15em] h-[1.6em] w-[1em] rounded-[0.2em]" />
			<span className="bg-night absolute top-[10em] -left-[0.15em] h-[3em] w-[1em] rounded-[0.2em]" />
			<span className="bg-night absolute top-[11em] -right-[0.15em] h-[4.6em] w-[1em] rounded-[0.2em]" />
			<div className="bg-night shadow-soft relative h-full rounded-[3.2em] p-[0.45em]">
				<div className="text-ink h-full rounded-[2.8em] bg-white px-[1.2em] py-[0.8em]">
					<Bar at={props.at} />
					<p className="mt-[1.2em] flex items-center gap-[1em] font-medium">
						<span className="heading flex flex-1 items-center text-[1.25em] font-bold">
							<ChevronLeft
								strokeWidth={2.5}
								className="text-soft -ml-[0.2em] size-[1em]"
							/>
							Mint
						</span>
						{PAGES.map((page) => (
							<span
								key={page}
								className={
									page === props.page
										? "decoration-blue underline decoration-[0.2em] underline-offset-[0.45em]"
										: "text-soft"
								}
							>
								{page}
							</span>
						))}
					</p>
					<p className="heading mt-[1.1em] text-[1.65em] leading-[1.15] text-balance">
						{props.title}
					</p>
					{props.children}
				</div>
			</div>
		</div>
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

/** The events of an app, 15 to a row. */
export function PhoneBars({ fills }: { fills: Fill[] }) {
	return (
		<div className="mt-[0.9em] space-y-[0.6em]">
			{Array.from({ length: Math.ceil(fills.length / 15) }, (_, row) => (
				// A row moves as one. Each bar on its own made scrolling slow.
				<div
					// biome-ignore lint/suspicious/noArrayIndexKey: its place is what it is
					key={row}
					style={{ "--delay": `${row * 80}ms` } as CSSProperties}
					className="pop grid origin-bottom grid-cols-[repeat(15,minmax(0,1fr))]"
				>
					{fills.slice(row * 15, row * 15 + 15).map((fill, index) => (
						<span
							// biome-ignore lint/suspicious/noArrayIndexKey: nothing else tells them apart
							key={index}
							className="h-[2.4em] px-[0.08em]"
						>
							<span className={`block rounded-[0.2em] ${look(fill, true)}`} />
						</span>
					))}
				</div>
			))}
		</div>
	);
}

/** The top of the phone. */
function Bar({ at }: { at: number }) {
	return (
		<div className="flex items-center justify-between px-[0.8em] font-semibold">
			<span className="w-[4em]">
				{new Date(at).toLocaleTimeString(undefined, {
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
						className="bg-ink w-[0.2em] rounded-full"
						style={{ height: `${height}em` }}
					/>
				))}
				<span className="bg-ink ml-[0.3em] h-[0.8em] w-[1.6em] rounded-[0.25em]" />
			</span>
		</div>
	);
}
