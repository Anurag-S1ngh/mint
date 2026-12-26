import {
	isLate,
	useInView,
	usePageHidden,
	useSeen,
	useSmoothScroll,
} from "@/lib/motion";
import { Affected } from "./affected";
import { Problem, Title } from "./basics";
import { Closing } from "./closing";
import { type Demo, DemoButton, useDemo } from "./demo";
import { Features } from "./features";
import { Promises } from "./promises";
import { Questions } from "./questions";
import { Safety } from "./safety";
import { Slats } from "./slats";
import { Steps } from "./steps";
import { Words } from "./words";

/** What a visitor without a sandbox sees, whichever page they opened. */
export function Start() {
	const demo = useDemo();
	useSmoothScroll();
	// The end of the sheet, once it is a little up the screen or anywhere above:
	// the last part lies behind it, so nobody sees that one any earlier.
	const { ref: end, "data-seen": isUncovered } = useSeen<HTMLDivElement>(
		"99999px 0px -10% 0px",
	);
	return (
		<main className="curtain">
			<div className="relative">
				<Hero demo={demo} />
			</div>
			<div>
				<Affected />
				<Steps />
				<Promises />
				<Features />
				<Safety />
				<Questions />
				<div ref={end} />
			</div>
			<Closing demo={demo} parts={PARTS} isUncovered={isUncovered} />
		</main>
	);
}

const PARTS = [
	["#how", "How it works"],
	["#alerts", "Alerts"],
	["#questions", "Questions"],
] as const;

function Menu({ demo }: { demo: Demo }) {
	return (
		<header className="mx-auto grid w-full max-w-6xl grid-cols-[1fr_auto] items-center gap-4 self-start px-5 py-4 md:grid-cols-[1fr_auto_1fr]">
			<p className="text-xl font-bold tracking-tight">Mint</p>
			<nav
				aria-label="On this page"
				className="hidden rounded-full bg-white/15 px-2 md:flex"
			>
				{PARTS.map(([to, name]) => (
					<a
						key={to}
						href={to}
						className="flex min-h-10 items-center rounded-full px-4 font-medium hover:opacity-75 focus-visible:-outline-offset-2 focus-visible:outline-white"
					>
						{name}
					</a>
				))}
			</nav>
			<DemoButton
				demo={demo}
				className="pill text-ink justify-self-end bg-white hover:bg-white/90 focus-visible:outline-white"
			/>
		</header>
	);
}

function Hero({ demo }: { demo: Demo }) {
	// The page slides over the hero, which stays where it is. This scrolls away.
	const [marker, isInView] = useInView<HTMLDivElement>(0);
	const isHidden = usePageHidden();
	return (
		<>
			<section
				data-still={isLate}
				data-resting={!isInView || isHidden}
				className="bg-blue grain relative isolate grid min-h-svh grid-rows-[1fr_auto_1fr] text-white [--wave:1250ms]"
			>
				<Slats />
				<Menu demo={demo} />
				<div className="mx-auto flex max-w-md flex-col items-center px-5 py-6 text-center md:max-w-none">
					<Title
						name="Start"
						className="text-[clamp(2.25rem,11.8vw,2.875rem)] leading-[1.08] font-semibold tracking-tight text-balance md:max-w-6xl md:text-[min(8vw,5.5rem)]"
					>
						<Words>No Event Is Lost While Your Server Is Down</Words>
					</Title>
					<p className="coming mt-6 max-w-xl text-lg text-pretty [--after:720ms]">
						Mint saves every webhook before it sends it on, keeps trying until
						your app has it, and tells you when something needs you.
					</p>
					<DemoButton
						demo={demo}
						className="coming pill text-ink mt-8 min-h-12 bg-white px-7 text-base [--after:800ms] hover:bg-white/90 focus-visible:outline-white sm:min-h-12"
					/>
					<div className="coming mt-4 space-y-2 [--after:800ms]">
						<Problem error={demo.error} />
						<p className="max-w-md text-sm text-pretty">
							No account. You get a private sandbox with its own Stripe address
							and two test apps. It is deleted after 30 days without use.
						</p>
					</div>
				</div>
			</section>
			<div
				ref={marker}
				className="pointer-events-none absolute! inset-x-0 top-0 h-svh"
			/>
		</>
	);
}
