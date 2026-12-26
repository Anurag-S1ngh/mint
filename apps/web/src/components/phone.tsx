import type { ReactNode } from "react";

/** All its sizes are in em, so it grows and shrinks with its card. */
export function Phone(props: {
	at: number;
	title: string;
	children: ReactNode;
}) {
	return (
		<div className="relative mt-[7cqw] h-[36em] w-[18.5em] shrink-0 text-[3.6cqw] leading-normal text-white">
			<span className="absolute top-[7em] -left-[0.2em] h-[1.6em] w-[1em] rounded-[0.2em] bg-[#4a4a47]" />
			<span className="absolute top-[10em] -left-[0.2em] h-[3em] w-[1em] rounded-[0.2em] bg-[#4a4a47]" />
			<span className="absolute top-[11em] -right-[0.2em] h-[4.6em] w-[1em] rounded-[0.2em] bg-[#4a4a47]" />
			<div className="relative h-full rounded-[3.3em] bg-linear-to-br from-[#8a8a85] via-[#3b3b39] to-[#6f6f6a] p-[0.2em]">
				<div className="flex h-full flex-col rounded-[3.1em] border-[0.35em] border-black bg-[#0c0c0c] px-[1.4em] py-[0.9em]">
					<Bar at={props.at} />
					<p className="mt-[1em] text-[1.35em] font-semibold">{props.title}</p>
					{props.children}
				</div>
			</div>
		</div>
	);
}

/** The top of the phone. */
function Bar({ at }: { at: number }) {
	return (
		<div className="flex items-center justify-between px-[0.6em] font-semibold">
			<span className="w-[4em]">
				{new Date(at).toLocaleTimeString(undefined, {
					hour: "numeric",
					minute: "2-digit",
					hourCycle: "h23",
				})}
			</span>
			<span className="h-[1.5em] w-[5em] rounded-full bg-black" />
			<span className="flex w-[4em] items-end justify-end gap-[0.15em]">
				{[0.35, 0.5, 0.65, 0.8].map((height) => (
					<span
						key={height}
						className="w-[0.2em] rounded-full bg-white"
						style={{ height: `${height}em` }}
					/>
				))}
				<span className="ml-[0.3em] h-[0.8em] w-[1.6em] rounded-[0.25em] bg-white" />
			</span>
		</div>
	);
}
