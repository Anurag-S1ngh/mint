import { Heading, Problem } from "./basics";
import { type Demo, DemoButton } from "./demo";

/** The end of the start page: once more into the demo, and where things are. */
export function Closing(props: {
	demo: Demo;
	parts: readonly (readonly [to: string, name: string])[];
}) {
	const { demo, parts } = props;
	return (
		<>
			<section className="blocks relative isolate flex min-h-[70svh] items-center overflow-hidden text-white md:min-h-[80svh]">
				<div className="mx-auto flex max-w-4xl flex-col items-center px-10 py-16 text-center">
					<Heading isLast>Break an app and watch nothing get lost</Heading>
					<p className="mt-4 max-w-md text-base leading-relaxed text-pretty">
						The demo comes with two test apps and{" "}
						<span className="whitespace-nowrap">made-up</span> orders. No
						account needed.
					</p>
					<DemoButton
						demo={demo}
						className="pill text-ink mt-8 min-h-12 bg-white px-7 text-base hover:bg-white/90 focus-visible:outline-white sm:min-h-12"
					/>
					<div className="mt-3 empty:hidden">
						<Problem error={demo.error} />
					</div>
				</div>
			</section>
			<footer className="overflow-hidden px-5 pt-8 pb-5 md:pt-12">
				<div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2">
					<p className="text-lg font-medium text-pretty">
						No event is lost while your server is down.
					</p>
					<nav aria-label="Start page" className="flex flex-wrap gap-x-6">
						{parts.map(([to, name]) => (
							<a
								key={to}
								href={to}
								className="text-soft hover:text-ink flex min-h-11 items-center"
							>
								{name}
							</a>
						))}
					</nav>
				</div>
				{/* As wide as the page, whatever the width. */}
				<div className="@container mt-8 md:mt-12">
					<p className="wordmark font-round text-blue font-semibold">Mint</p>
				</div>
			</footer>
		</>
	);
}
