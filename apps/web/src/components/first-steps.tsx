import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { memo } from "react";

import { orpc } from "@/lib/orpc";
import { useOverview } from "@/lib/overview";
import { type Fill, look } from "./bars";
import { Section } from "./basics";
import { Icon } from "./icon";

/** How far a new visitor is, until they have seen one outage come and go. */
function useSteps() {
	const { data, interval } = useOverview();
	const outages = useQuery(
		orpc.outages.queryOptions({ refetchInterval: interval }),
	);
	if (!data || !outages.data) return null;
	if (outages.data.some((outage) => outage.recovered_at)) return null;
	const app = data.apps.find((one) => one.test_mode);
	if (!app) return null;
	// Trouble at an app of their own says nothing about these steps.
	const testApps = data.apps.filter((one) => one.test_mode);
	const wasDown = outages.data.some((outage) =>
		testApps.some((one) => one.id === outage.app_id),
	);
	const isBroken = app.test_mode !== "ok" || wasDown;
	const isSent = isBroken && testApps.some((one) => one.failing_since);
	return { name: app.name, isBroken, isSent };
}

/** On the test bench, right above what they are about. */
export const FirstSteps = memo(function FirstSteps() {
	const at = useSteps();
	if (!at) return null;
	const steps = [
		{ text: `Set ${at.name} to Fail.`, done: at.isBroken },
		{ text: "Send 10 events. None of them gets lost.", done: at.isSent },
		{ text: `Set ${at.name} back to Succeed. They all arrive.`, done: false },
	];
	return (
		<div className="@container">
			<Section title="Try it in 3 steps">
				<ol className="mb-4 grid gap-3 @xl:grid-cols-3">
					{steps.map(({ text, done }, index) => (
						<li
							key={text}
							className={`panel flex items-start gap-3 p-4 ${done ? "text-soft" : ""}`}
						>
							<span
								className={`flex size-6 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${done ? "bg-cream-dark text-ink" : "bg-blue text-white"}`}
							>
								{index + 1}
							</span>
							<span>
								{text}
								{done && " Done."}
							</span>
						</li>
					))}
				</ol>
			</Section>
		</div>
	);
});

/** The same steps on the page they start from, with what will happen drawn. */
export const FirstOutage = memo(function FirstOutage() {
	const at = useSteps();
	if (!at) return null;
	return (
		<Section title="Try it in 3 steps">
			<div className="panel p-5 sm:p-7">
				<ol className="divide-line grid divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
					<Step
						title={`Break ${at.name}`}
						text="Set it to Fail on the test bench."
						isDone={at.isBroken}
						delivered={10}
					/>
					<Step
						title="Send 10 events"
						text="They wait here. None get lost."
						isDone={at.isSent}
						delivered={0}
					/>
					<Step
						title={`Fix ${at.name}`}
						text="Set it to Succeed. They all arrive."
						isDone={false}
						delivered={5}
					/>
				</ol>
				<Link
					to="/test"
					className="pill pill-dark mt-6 w-full sm:mt-7 sm:w-fit"
				>
					<Icon name="arrow" />
					Go to the test bench
				</Link>
			</div>
		</Section>
	);
});

function Step(props: {
	title: string;
	text: string;
	isDone: boolean;
	/** How many of the 10 bars. The others wait. */
	delivered: number;
}) {
	const { title, text, isDone, delivered } = props;
	return (
		<li className="py-6 first:pt-0 last:pb-0 sm:px-4 sm:py-0 sm:first:pl-0 sm:last:pr-0 lg:px-7">
			<div aria-hidden="true" className="flex h-7 max-w-40 gap-[3px]">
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
			</div>
			<h3
				className={`mt-4 flex items-center gap-1.5 text-base font-semibold ${isDone ? "text-soft" : ""}`}
			>
				{title}
				{isDone && (
					<>
						<Check
							aria-hidden="true"
							strokeWidth={3}
							className="text-blue size-4 shrink-0"
						/>
						<span className="sr-only">, done</span>
					</>
				)}
			</h3>
			<p className="text-soft mt-1 text-pretty">{text}</p>
		</li>
	);
}
