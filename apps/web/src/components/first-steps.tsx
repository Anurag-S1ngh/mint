import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { type CSSProperties, memo, useState } from "react";

import { firstSteps } from "@/lib/first-steps";
import { orpc } from "@/lib/orpc";
import { type App, BUSY, useOverview } from "@/lib/overview";
import { outageProgress } from "@/lib/status";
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
	// What was sent can't be taken back. When the app is fixed, the outages only
	// know a moment later, and the card would go back a step until then.
	const [most, setMost] = useState(0);
	if (at && at.done > Math.max(most, 1)) setMost(at.done);
	if (!at || !(isOpen || wasThere)) return null;
	return { ...at, done: Math.max(at.done, most) };
}

const STEPS = 3;

/** What to try first. A white card lies under the step that is next. */
export const FirstSteps = memo(function FirstSteps(props: {
	/** Not on the test bench itself. */
	hasLink?: boolean;
}) {
	const at = useSteps();
	if (!at) return null;
	const { name, done, controls } = at;
	const step = (index: number) => ({
		number: index + 1,
		isDone: index < done,
		control: index === done ? controls[index] : undefined,
	});
	return (
		<Section title="Try it in 3 steps">
			<div className="panel p-2 sm:p-3">
				{/* All steps are as large, so the card only has to move. */}
				<div
					className="relative isolate [--gap:0.25rem] sm:[--gap:0.5rem]"
					style={{ "--at": Math.min(done, STEPS - 1) } as CSSProperties}
				>
					<ol className="grid auto-rows-fr gap-(--gap) sm:grid-cols-3">
						<Step
							title={`Break ${name}`}
							text={
								props.hasLink
									? "Set it to Fail on the test bench."
									: "Set it to Fail below."
							}
							{...step(0)}
						/>
						<Step
							title="Send 10 events"
							text="They wait here. None get lost."
							{...step(1)}
						/>
						<Step
							title={`Fix ${name}`}
							text="Set it to Succeed. They all arrive."
							{...step(2)}
						/>
					</ol>
					<span
						aria-hidden="true"
						className={`pointer-events-none absolute top-0 left-0 -z-1 h-[calc((100%-2*var(--gap))/3)] w-full translate-y-[calc(var(--at)*(100%+var(--gap)))] rounded-[14px] bg-white shadow-[0_0.25rem_1rem_rgb(52_52_51/0.06)] transition-[translate,opacity] duration-450 ease-[cubic-bezier(0.3,0.8,0.3,1)] motion-reduce:transition-none sm:h-full sm:w-[calc((100%-2*var(--gap))/3)] sm:translate-x-[calc(var(--at)*(100%+var(--gap)))] sm:translate-y-0 ${done < STEPS ? "" : "opacity-0"}`}
					/>
				</div>
				{props.hasLink && (
					<Link
						to="/test"
						className="pill pill-dark m-3 mt-4 max-sm:flex sm:m-4"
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
	number: number;
	title: string;
	text: string;
	isDone: boolean;
	/** Where to do it on the test bench. Only the step that is next has it. */
	control?: string;
}) {
	const { number, title, text, isDone, control } = props;
	// Only what happens while someone looks moves.
	const [wasDone] = useState(isDone);
	const isNext = Boolean(control);
	const colors = isDone
		? "bg-blue-light/45 text-blue"
		: isNext
			? "bg-blue text-white"
			: "bg-line text-soft";
	const inside = (
		<>
			<span
				aria-hidden="true"
				className={`grid size-7 shrink-0 place-items-center rounded-[8px] text-sm font-semibold transition-colors duration-300 ${colors}`}
			>
				{isDone ? (
					<Check
						strokeWidth={3}
						className={`size-4 ${wasDone ? "" : "ticking"}`}
					/>
				) : (
					number
				)}
			</span>
			<div className="min-w-0">
				<h3
					className={`text-base leading-7 font-semibold transition-colors duration-300 ${isNext ? "" : "text-soft"}`}
				>
					{title}
					{isDone && <span className="sr-only">, done</span>}
					{isNext && <span className="sr-only">, next</span>}
				</h3>
				<p className="text-soft text-sm text-balance max-[22.5rem]:text-[13px]">
					{text}
				</p>
			</div>
		</>
	);
	const place = "flex h-full items-start gap-3 rounded-[14px] p-3 lg:p-4";
	return (
		<li aria-current={isNext ? "step" : undefined}>
			{control ? (
				<Link
					to="/test"
					hash={control}
					// The test bench does it, once the control is there.
					hashScrollIntoView={false}
					className={place}
				>
					{inside}
				</Link>
			) : (
				<div className={place}>{inside}</div>
			)}
		</li>
	);
}
