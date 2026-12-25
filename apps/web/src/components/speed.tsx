import { NORMAL, SPED_UP } from "@mint/senders/timing";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { duration } from "@/lib/format";
import { orpc, queryClient } from "@/lib/orpc";
import { type Overview, useOverview } from "@/lib/overview";
import { Button, Problem, Section } from "./basics";

/** On every page, so nobody takes these times for the real ones. */
export function SpeedBanner() {
	const { data } = useOverview();
	if (!data?.spedUp) return null;
	return (
		<p className="mb-6 rounded border border-neutral-900 p-3">
			<strong>Time is sped up for testing.</strong> Alerts come after about{" "}
			{duration(data.waits.alertAfter)} and retries stop after about{" "}
			{duration(data.waits.giveUpAfter)}.{" "}
			<Link to="/test" className="underline">
				Change it
			</Link>
		</p>
	);
}

export function SpeedSwitch({ overview }: { overview: Overview }) {
	const { spedUp, demo, apps } = overview;
	const change = useMutation(
		orpc.setSpeed.mutationOptions({
			onSettled: () => queryClient.invalidateQueries(),
		}),
	);
	if (!demo) return null;
	const busy = apps.some((app) => app.failing_since || app.waiting > 0);
	return (
		<Section title="Speed up time">
			<p className="text-sm">
				See a whole outage in about a minute. The same code retries and alerts,
				only the waits are shorter.
			</p>
			<table className="w-full text-left text-sm">
				<thead>
					<tr>
						<th className="py-1 font-medium">What</th>
						<th className="py-1 font-medium">Normal</th>
						<th className="py-1 font-medium">Sped up, about</th>
					</tr>
				</thead>
				<tbody>
					{WAITS.map(([what, wait]) => (
						<tr key={what} className="border-t border-neutral-200">
							<th className="py-1 pr-2 font-normal">{what}</th>
							<td className="py-1 pr-2">{duration(NORMAL[wait])}</td>
							<td className="py-1">{duration(SPED_UP[wait])}</td>
						</tr>
					))}
				</tbody>
			</table>
			<p>
				{spedUp ? "Time is sped up now." : "Time runs at normal speed now."}
			</p>
			<Button
				disabled={change.isPending || busy}
				aria-describedby="speed-note"
				onClick={() => change.mutate({ spedUp: !spedUp })}
			>
				{spedUp ? "Back to normal speed" : "Speed up time"}
			</Button>
			<p id="speed-note" className="text-sm">
				{busy
					? "You can change this once nothing is waiting or failing. Set your test apps to Succeed and send one event."
					: "Cloudflare's timers can be 10 to 15 seconds late, so alerts can be too."}
			</p>
			<Problem error={change.error} />
		</Section>
	);
}

const WAITS = [
	["First alert", "alertAfter"],
	["Reminder", "remindAfter"],
	["Retries stop", "giveUpAfter"],
	["Longest answer", "replyWithin"],
] as const;
