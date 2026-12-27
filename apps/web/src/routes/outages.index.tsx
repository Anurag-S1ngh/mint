import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Bar, BarKey, ROW } from "@/components/bars";
import { PARTS, Page, Problem, Section } from "@/components/basics";
import { Happened } from "@/components/happened";
import { count, time } from "@/lib/format";
import { type client, orpc } from "@/lib/orpc";
import { useOverview } from "@/lib/overview";

export const Route = createFileRoute("/outages/")({ component: OutagesPage });

type Outage = Awaited<ReturnType<typeof client.outages>>[number];

function OutagesPage() {
	const { interval } = useOverview();
	const { data, error } = useQuery(
		orpc.outages.queryOptions({ refetchInterval: interval }),
	);
	const open = data?.filter((outage) => !isOver(outage)) ?? [];
	const past = data?.filter(isOver) ?? [];
	const barKey = data?.some((outage) => outage.events > 0) && (
		<div className="pt-2">
			<BarKey
				isSmall
				isDown={open.some(isAppDown)}
				needsYou={data.some((outage) => outage.needs_you > 0)}
				waiting={data.some((outage) => outage.waiting > 0)}
				hasUnsent={data.some((outage) => outage.removed > 0)}
			/>
		</div>
	);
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
			{/* On a phone a little closer to the title than on other pages. */}
			{data && data.length > 0 && (
				<div className={`max-sm:-mt-2 ${PARTS}`}>
					{open.length > 0 && (
						<Section title="Going on now">
							<List outages={open} />
							{past.length === 0 && barKey}
						</Section>
					)}
					{past.length > 0 && (
						<Section title="Over">
							<List outages={past} />
							{barKey}
						</Section>
					)}
				</div>
			)}
		</Page>
	);
}

const isOver = (outage: Outage) =>
	Boolean(outage.recovered_at ?? outage.settled_at);

const isAppDown = (outage: Outage) =>
	outage.kind === "app_down" && !isOver(outage);

function List({ outages }: { outages: Outage[] }) {
	return (
		<ul className="panel divide-line divide-y">
			{outages.map((outage) => (
				<li key={outage.id} className="relative space-y-4 p-5 sm:p-7">
					<div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
						<Link
							to="/outages/$id"
							params={{ id: outage.id }}
							className={`heading flex min-h-8 items-center text-xl after:absolute after:inset-0 hover:underline ${isAppDown(outage) ? "text-down" : "hover:text-blue"}`}
						>
							<Happened outage={outage} />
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
function fillAt(outage: Outage, index: number) {
	const { delivered, events, needs_you, removed } = outage;
	if (index < delivered) return "delivered";
	if (index < events - removed - needs_you) return "waiting";
	return index < events - removed ? "failed" : "unsent";
}

/** One row, or two on a phone. The numbers below say the rest. */
const MOST = 50;

/** A bar for each event the outage held up. */
function HeldUp({ outage }: { outage: Outage }) {
	if (outage.events === 0) return null;
	return (
		<div aria-hidden="true" className="space-y-1">
			<div className={ROW}>
				{Array.from({ length: Math.min(outage.events, MOST) }, (_, index) => (
					<Bar
						key={index}
						fill={fillAt(outage, index)}
						isDown={isAppDown(outage)}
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
