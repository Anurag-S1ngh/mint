import { NORMAL, SPED_UP } from "@mint/senders/timing";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { duration } from "@/lib/format";
import { orpc, queryClient } from "@/lib/orpc";
import { type Overview, useOverview } from "@/lib/overview";
import { Button, Problem, Setting } from "./basics";

/** On every page, so nobody takes these times for the real ones. */
export function SpeedBanner() {
	const { data } = useOverview();
	if (!data?.spedUp) return null;
	return (
		<p className="panel mb-10 px-5 py-3.5">
			<strong>Time is sped up for testing.</strong> Alerts come after about{" "}
			{duration(data.waits.alertAfter)} and retries stop after about{" "}
			{duration(data.waits.giveUpAfter)}.{" "}
			<Link to="/test" className="link">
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
		<Setting
			title="Speed up time"
			about={
				<p>
					See a whole outage in about a minute. The same code retries and
					alerts, only the waits are shorter.
				</p>
			}
		>
			<table className="w-full text-left text-sm tabular-nums">
				<thead>
					<tr>
						<th className="text-soft py-2 font-medium">What</th>
						<th className="text-soft py-2 font-medium">Normal</th>
						<th className="text-soft py-2 font-medium">Sped up, about</th>
					</tr>
				</thead>
				<tbody>
					{WAITS.map(([what, wait]) => (
						<tr key={what} className="border-line border-t">
							<th className="py-2 pr-2 font-normal">{what}</th>
							<td className="py-2 pr-2">{duration(NORMAL[wait])}</td>
							<td className="py-2">{duration(SPED_UP[wait])}</td>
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
			<p id="speed-note" className="text-soft text-sm">
				{busy
					? "You can change this once nothing is waiting or failing. Set your test apps to Succeed and send one event."
					: "Cloudflare's timers can be 10 to 15 seconds late, so alerts can be too."}
			</p>
			<Problem error={change.error} />
		</Setting>
	);
}

const WAITS = [
	["First alert", "alertAfter"],
	["Reminder", "remindAfter"],
	["Retries stop", "giveUpAfter"],
	["Longest answer", "replyWithin"],
] as const;
