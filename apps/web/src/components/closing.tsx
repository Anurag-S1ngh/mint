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
			<section className="bg-cream-light">
				<div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 px-5 py-16 md:flex-row md:items-center md:py-24">
					<div>
						<Heading>Break an app and watch nothing get lost</Heading>
						<p className="text-soft mt-4 max-w-md text-base leading-relaxed text-pretty">
							The demo comes with two test apps and made-up orders. No account
							needed.
						</p>
					</div>
					<div className="space-y-3">
						<DemoButton
							demo={demo}
							className="pill pill-dark min-h-12 px-7 text-base sm:min-h-12"
						/>
						<Problem error={demo.error} />
					</div>
				</div>
			</section>
			<footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-5 py-8">
				<p className="text-xl font-bold tracking-tight">Mint</p>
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
			</footer>
		</>
	);
}
