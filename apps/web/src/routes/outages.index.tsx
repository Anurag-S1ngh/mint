import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { Page, Problem, Section } from "@/components/basics";
import { count, time, useNow } from "@/lib/format";
import { type client, orpc } from "@/lib/orpc";
import { useOverview } from "@/lib/overview";
import { whatHappened } from "@/lib/status";

export const Route = createFileRoute("/outages/")({ component: OutagesPage });

type Outage = Awaited<ReturnType<typeof client.outages>>[number];

function OutagesPage() {
	const { interval } = useOverview();
	const { data, error } = useQuery(
		orpc.outages.queryOptions({ refetchInterval: interval }),
	);
	const now = useNow();
	const open = data?.filter((outage) => !isOver(outage)) ?? [];
	const past = data?.filter(isOver) ?? [];
	return (
		<Page name="Outages" title="Outages">
			<Problem error={error} />
			{!data && !error && <p>Loading…</p>}
			{data?.length === 0 && (
				<p>
					None yet. Make an app fail on the{" "}
					<Link className="underline" to="/test">
						test bench
					</Link>{" "}
					and send 10 events to see one.
				</p>
			)}
			{open.length > 0 && (
				<Section title="Going on now">
					<List outages={open} now={now} />
				</Section>
			)}
			{past.length > 0 && (
				<Section title="Over">
					<List outages={past} now={now} />
				</Section>
			)}
		</Page>
	);
}

const isOver = (outage: Outage) =>
	Boolean(outage.recovered_at ?? outage.settled_at);

function List({ outages, now }: { outages: Outage[]; now: number }) {
	return (
		<ul className="divide-y divide-neutral-200">
			{outages.map((outage) => (
				<li key={outage.id} className="py-3">
					<Link
						to="/outages/$id"
						params={{ id: outage.id }}
						className="flex min-h-8 items-center hover:underline"
					>
						{whatHappened(outage, now)}
					</Link>
					<p className="text-sm text-neutral-600">
						From {time(outage.started_at)}
						{outage.sped_up === 1 && " · Test with time sped up"}
					</p>
					<p className="text-sm">
						{[
							count(outage.events, "event"),
							`${count(outage.customers, "customer")} who paid`,
							`${outage.delivered} delivered`,
							outage.waiting > 0 && `${outage.waiting} waiting`,
							outage.needs_you > 0 && `${outage.needs_you} need you`,
							outage.removed > 0 &&
								`${outage.removed} not delivered, app removed`,
						]
							.filter(Boolean)
							.join(" · ")}
					</p>
				</li>
			))}
		</ul>
	);
}
