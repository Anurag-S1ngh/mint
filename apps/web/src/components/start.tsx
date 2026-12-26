import { Affected } from "./affected";
import { Problem, Title } from "./basics";
import { Closing } from "./closing";
import { type Demo, DemoButton, useDemo } from "./demo";
import { Details } from "./details";
import { Features } from "./features";
import { Promises } from "./promises";
import { Questions } from "./questions";
import { Safety } from "./safety";
import { Steps } from "./steps";

/** What a visitor without a sandbox sees, whichever page they opened. */
export function Start() {
	const demo = useDemo();
	return (
		<main>
			<Hero demo={demo} />
			<Affected />
			<Steps />
			<Promises />
			<Features />
			<Safety />
			<Details />
			<Questions />
			<Closing demo={demo} parts={PARTS} />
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
		<header className="mx-auto flex w-full max-w-6xl items-center gap-8 self-start px-5 py-4">
			<p className="text-xl font-bold tracking-tight">Mint</p>
			<nav aria-label="On this page" className="hidden gap-7 sm:flex">
				{PARTS.map(([to, name]) => (
					<a
						key={to}
						href={to}
						className="flex min-h-10 items-center font-medium hover:opacity-75 focus-visible:outline-white"
					>
						{name}
					</a>
				))}
			</nav>
			<DemoButton
				demo={demo}
				className="pill text-ink ml-auto bg-white hover:bg-white/90 focus-visible:outline-white"
			/>
		</header>
	);
}

function Hero({ demo }: { demo: Demo }) {
	return (
		<section className="slats relative isolate grid min-h-svh grid-rows-[1fr_auto_1fr] text-white">
			<Menu demo={demo} />
			<div className="mx-auto flex max-w-md flex-col items-center px-5 py-6 text-center md:max-w-3xl">
				<Title
					name="Start"
					className="text-[2.5rem] leading-[1.08] font-semibold tracking-tight text-balance lg:text-6xl"
				>
					No event is lost while your server is down
				</Title>
				<p className="mt-6 max-w-xl text-lg text-pretty">
					Mint saves every webhook before it sends it on, keeps trying until
					your app has it, and tells you when something needs you.
				</p>
				<DemoButton
					demo={demo}
					className="pill text-ink mt-8 min-h-12 bg-white px-7 text-base hover:bg-white/90 focus-visible:outline-white sm:min-h-12"
				/>
				<div className="mt-4 space-y-2">
					<Problem error={demo.error} />
					<p className="max-w-md text-sm text-pretty">
						No account. You get a private sandbox with its own Stripe address
						and two test apps. It is deleted after 30 days without use.
					</p>
				</div>
			</div>
		</section>
	);
}
