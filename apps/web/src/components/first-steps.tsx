import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { memo, useState } from "react";

import { firstSteps } from "@/lib/first-steps";
import { orpc } from "@/lib/orpc";
import { type App, BUSY, useOverview } from "@/lib/overview";
import { outageProgress } from "@/lib/status";
import { type Fill, look } from "./bars";
import { Section } from "./basics";
import { Icon } from "./icon";

/** Until they have seen one outage come and go, and then until they leave. */
function useSteps() {
	const { data, interval } = useOverview();
	const outages = useQuery(
		orpc.outages.queryOptions({
			// The overview can be done first. Then this is still a step behind.
			refetchInterval: ({ state }) =>
				state.data?.some((outage) => outage.waiting > 0) ? BUSY : interval,
		}),
	);
	const at = data && outages.data ? firstSteps(data.apps, outages.data) : null;
	// Going away at the last step would move the bars that turn blue below it.
	const [wasThere, setWasThere] = useState(false);
	const isOpen = at !== null && at.done < STEPS;
	if (isOpen && !wasThere) setWasThere(true);
	return isOpen || wasThere ? at : null;
}

const STEPS = 3;

/** What to try first, with what will happen drawn above each step. */
export const FirstSteps = memo(function FirstSteps(props: {
	/** Not on the test bench itself. */
	hasLink?: boolean;
}) {
	const at = useSteps();
	if (!at) return null;
	const { name, done, controls } = at;
	const step = (index: number) => ({
		isDone: index < done,
		control: index === done ? controls[index] : undefined,
	});
	return (
		<Section title="Try it in 3 steps">
			<div className="panel p-5 sm:p-7">
				<ol className="divide-line isolate grid divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
					<Step
						title={`Break ${name}`}
						text={
							props.hasLink
								? "Set it to Fail on the test bench."
								: "Set it to Fail below."
						}
						{...step(0)}
						delivered={10}
					/>
					<Step
						title="Send 10 events"
						text="They wait here. None get lost."
						{...step(1)}
						delivered={0}
					/>
					<Step
						title={`Fix ${name}`}
						text="Set it to Succeed. They all arrive."
						{...step(2)}
						delivered={5}
					/>
				</ol>
				{props.hasLink && (
					<Link
						to="/test"
						className="pill pill-dark mt-6 w-full sm:mt-7 sm:w-fit"
					>
						<Icon name="arrow" />
						Go to the test bench
					</Link>
				)}
			</div>
		</Section>
	);
});

/** Under the bars that just turned blue: how it ended, and where to go on. */
export function WhatNow({ app }: { app: App }) {
	const fixed = useSteps()?.fixed;
	if (fixed?.app_id !== app.id || app.failing_since) return null;
	if (fixed.waiting > 0) return null;
	return (
		// Once the bars had their turn.
		<div className="flex flex-wrap items-center gap-x-5 transition-opacity delay-1500 duration-300 motion-reduce:transition-none starting:opacity-0">
			<p className="py-2.5">{outageProgress(fixed)}</p>
			<Link
				to="/outages/$id"
				params={{ id: fixed.id }}
				className="link flex min-h-11 items-center"
			>
				See its report
			</Link>
			<Link to="/setup" className="link flex min-h-11 items-center">
				Connect your own Stripe
			</Link>
		</div>
	);
}

function Step(props: {
	title: string;
	text: string;
	isDone: boolean;
	/** Where to do it on the test bench. Only the step that is next has it. */
	control?: string;
	/** How many of the 10 bars. The others wait. */
	delivered: number;
}) {
	const { title, text, isDone, control, delivered } = props;
	// Only what happens while someone looks moves.
	const [first] = useState({ isDone, isNext: Boolean(control) });
	const inside = (
		<>
			<span aria-hidden="true" className="flex h-7 max-w-40 gap-[3px]">
				{Array.from({ length: 10 }, (_, index) => {
					const fill: Fill = index < 10 - delivered ? "waiting" : "delivered";
					return (
						<span
							// biome-ignore lint/suspicious/noArrayIndexKey: they never move
							key={index}
							className="flex-1"
						>
							<span className={`block rounded-[4px] ${look(fill, true)}`} />
						</span>
					);
				})}
			</span>
			<h3
				className={`mt-4 flex flex-wrap items-center gap-x-1.5 text-base font-semibold ${isDone ? "text-soft" : ""}`}
			>
				<span className="group-hover:underline">{title}</span>
				{isDone && (
					<>
						<Check
							aria-hidden="true"
							strokeWidth={3}
							className={`text-blue size-4 shrink-0 ${first.isDone ? "" : "ticking"}`}
						/>
						<span className="sr-only">, done</span>
					</>
				)}
				{control && (
					<span className="bg-blue ml-1 rounded-full px-2.5 py-px text-sm font-medium text-white">
						Next
					</span>
				)}
			</h3>
			<p className="text-soft mt-1 text-pretty">{text}</p>
		</>
	);
	return (
		<li
			aria-current={control ? "step" : undefined}
			className="py-6 first:pt-0 last:pb-0 sm:px-4 sm:py-0 sm:first:pl-0 sm:last:pr-0 lg:px-7"
		>
			{control ? (
				<Link
					to="/test"
					hash={control}
					// The test bench does it, once the control is there.
					hashScrollIntoView={false}
					className="group relative -m-3 block rounded-2xl p-3"
				>
					<span
						aria-hidden="true"
						className={`outline-blue absolute inset-0 -z-1 rounded-2xl bg-white outline-2 ${first.isNext ? "" : "stepping"}`}
					/>
					{inside}
				</Link>
			) : (
				inside
			)}
		</li>
	);
}
