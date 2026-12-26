import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { memo } from "react";

import { orpc } from "@/lib/orpc";
import { useOverview } from "@/lib/overview";
import { Section } from "./basics";
import { Icon } from "./icon";

/** For new visitors, until they have seen one outage come and go. */
export const FirstSteps = memo(function FirstSteps() {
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

	const broken = app.test_mode !== "ok" || wasDown;
	const sent = broken && testApps.some((one) => one.failing_since);
	const steps = [
		{ text: `Set ${app.name} to Fail.`, done: broken },
		{ text: "Send 10 events. None of them gets lost.", done: sent },
		{ text: `Set ${app.name} back to Succeed. They all arrive.`, done: false },
	];
	return (
		<div className="@container">
			<Section title="Try it in 3 steps">
				<ol className="grid gap-3 @xl:grid-cols-3">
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
				<Link
					to="/test"
					activeProps={{ className: "hidden" }}
					className="pill pill-dark"
				>
					<Icon name="arrow" />
					Go to the test bench
				</Link>
			</Section>
		</div>
	);
});
