import { Heading, Problem } from "./basics";
import { type Demo, DemoButton } from "./demo";

/** The end of the start page: once more into the demo, and where things are. */
export function Closing(props: {
	demo: Demo;
	parts: readonly (readonly [to: string, name: string])[];
	isUncovered: boolean;
}) {
	const { demo, parts } = props;
	return (
		<div
			data-seen={props.isUncovered}
			className="blocks grain relative isolate flex min-h-lvh flex-col overflow-hidden text-white"
		>
			{/* A window with soft edges that runs down over brighter blocks. */}
			<div aria-hidden="true" className="wave">
				<div />
			</div>
			<section className="mx-auto flex max-w-4xl flex-1 flex-col items-center justify-center px-10 py-10 text-center">
				<Heading isLast>Break an app and watch nothing get lost</Heading>
				<p className="mt-4 max-w-md text-base leading-relaxed text-pretty">
					The demo comes with two test apps and{" "}
					<span className="whitespace-nowrap">made-up</span> orders. No account
					needed.
				</p>
				<DemoButton
					demo={demo}
					className="pill text-ink mt-8 min-h-12 bg-white px-7 text-base hover:bg-white/90 focus-visible:outline-white sm:min-h-12"
				/>
				<div className="mt-3 empty:hidden">
					<Problem error={demo.error} />
				</div>
			</section>
			{/* Between the blocks at both edges. */}
			<footer className="w-full px-[calc(var(--wide)*1.22+0.75rem)] md:px-[calc(var(--wide)*1.22+1rem)]">
				<div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-6 md:pb-10">
					<div>
						<p className="text-[2.5rem] leading-none font-bold tracking-tight">
							Mint
						</p>
					</div>
					<nav
						aria-label="Start page"
						className="flex flex-wrap gap-x-4 text-lg font-medium sm:gap-x-6 md:-mb-2.5 lg:gap-x-8"
					>
						{parts.map(([to, name]) => (
							<a
								key={to}
								href={to}
								className="flex min-h-11 items-center hover:opacity-75 focus-visible:outline-white"
							>
								{name}
							</a>
						))}
					</nav>
				</div>
			</footer>
		</div>
	);
}
