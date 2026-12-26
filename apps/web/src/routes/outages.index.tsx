import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { Page, Problem, Section } from "@/components/basics";
import { BlockKey, look } from "@/components/blocks";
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
					<Link className="link" to="/test">
						test bench
					</Link>{" "}
					and send 10 events to see one.
				</p>
			)}
			{data?.some((outage) => outage.events > 0) && (
				<BlockKey
					isDown={open.some(isAppDown)}
					needsYou={data.some((outage) => outage.needs_you > 0)}
					waiting={data.some((outage) => outage.waiting > 0)}
					hasUnsent={data.some((outage) => outage.removed > 0)}
				/>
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

const isAppDown = (outage: Outage) =>
	outage.kind === "app_down" && !isOver(outage);

function List({ outages, now }: { outages: Outage[]; now: number }) {
	return (
		<ul className="panel divide-line divide-y">
			{outages.map((outage) => (
				<li key={outage.id} className="space-y-3 p-5 sm:p-7">
					<div className="flex flex-wrap items-baseline justify-between gap-x-6">
						<Link
							to="/outages/$id"
							params={{ id: outage.id }}
							className={`heading flex min-h-8 items-center text-xl hover:underline ${isAppDown(outage) ? "text-down" : "hover:text-blue"}`}
						>
							{whatHappened(outage, now)}
						</Link>
						<p className="text-soft text-sm">
							From {time(outage.started_at)}
							{outage.sped_up === 1 && " · Test with time sped up"}
						</p>
					</div>
					<HeldUp outage={outage} />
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

/** Delivered first, then what still can be, then what never will. */
function fillAt({ delivered, events, removed }: Outage, index: number) {
	if (index < delivered) return "delivered";
	return index < events - removed ? "waiting" : "unsent";
}

/** Two rows on a laptop. The numbers below say the rest. */
const MOST = 50;

/** A block for each event the outage held up. */
function HeldUp({ outage }: { outage: Outage }) {
	if (outage.events === 0) return null;
	return (
		<div aria-hidden="true" className="space-y-1">
			<div className="grid grid-cols-10 gap-1.5 sm:grid-cols-[repeat(25,minmax(0,1fr))]">
				{Array.from({ length: Math.min(outage.events, MOST) }, (_, index) => (
					<span
						key={index}
						className={`h-7 rounded-lg border-2 ${look(fillAt(outage, index), isAppDown(outage))}`}
					/>
				))}
			</div>
			{outage.events > MOST && (
				<p className="text-soft text-sm">
					and {(outage.events - MOST).toLocaleString()} more
				</p>
			)}
		</div>
	);
}
