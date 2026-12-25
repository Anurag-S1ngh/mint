import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { orpc } from "@/lib/orpc";
import { useOverview } from "@/lib/overview";
import { Section } from "./basics";

/** For new visitors, until they have seen one outage come and go. */
export function FirstSteps() {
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
		<Section title="Try it in 3 steps">
			<ol className="list-decimal space-y-1 pl-5">
				{steps.map(({ text, done }) => (
					<li key={text} className={done ? "text-neutral-600" : undefined}>
						{text}
						{done && " Done."}
					</li>
				))}
			</ol>
			<Link
				to="/test"
				activeProps={{ className: "hidden" }}
				className="flex min-h-11 items-center underline"
			>
				Go to the test bench
			</Link>
		</Section>
	);
}
