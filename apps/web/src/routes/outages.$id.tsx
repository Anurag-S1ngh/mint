import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { Button, Page, Problem, Section } from "@/components/basics";
import { BlockKey, look } from "@/components/blocks";
import { EventLine, who } from "@/components/event-line";
import { Roll } from "@/components/roll";
import { SendAgain } from "@/components/send-again";
import { type Moment, Timeline } from "@/components/timeline";
import { downloadCsv } from "@/lib/csv";
import { count, kind, money, time, useNow } from "@/lib/format";
import { type client, orpc } from "@/lib/orpc";
import { useOverview } from "@/lib/overview";
import {
	deliveryStatus,
	outageProgress,
	outageTitle,
	whatHappened,
} from "@/lib/status";

export const Route = createFileRoute("/outages/$id")({
	component: () => <Report key={Route.useParams().id} />,
});

type Outage = Awaited<ReturnType<typeof client.outage>>;

function Report() {
	const { id } = Route.useParams();
	const { data: overview, interval } = useOverview();
	const { data: outage, error } = useQuery(
		orpc.outage.queryOptions({ input: { id }, refetchInterval: interval }),
	);
	const now = useNow();
	if (!outage) {
		return error ? (
			<Page name="Outage" title="We can't show this outage">
				<Problem error={error} />
				<Link className="link" to="/outages">
					See all outages
				</Link>
			</Page>
		) : (
			<p>Loading…</p>
		);
	}
	const paid = outage.rows.filter((row) => row.paid).length;
	const others = outage.rows.length - paid;
	return (
		<Page
			name={`Outage of ${outage.app}`}
			title={<Roll>{outageTitle(outage)}</Roll>}
		>
			<div className="max-w-2xl space-y-1">
				<p className="text-lg">
					{outageProgress(outage)}
					{outage.waiting > 0 && " The waiting ones send by themselves."}
				</p>
				<p className="text-soft">
					{whatHappened(outage, now)}, from {time(outage.started_at)}
					{outage.recovered_at && ` to ${time(outage.recovered_at)}`}.
				</p>
				{outage.sped_up === 1 && (
					<p className="text-soft">
						This was a test with time sped up. The waits were much shorter than
						normal.
					</p>
				)}
			</div>
			{outage.rows.length > 0 && (
				<div className="space-y-3">
					<BlockKey
						isDown={isDownNow(outage)}
						needsYou={outage.needs_you > 0}
						waiting={outage.waiting > 0}
						hasUnsent={outage.removed > 0}
					/>
					<HeldUp outage={outage} />
				</div>
			)}
			<div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-16">
				<div className="lg:order-last">
					<Section title="What happened">
						<Timeline moments={moments(outage)} />
					</Section>
				</div>
				<div className="min-w-0 space-y-10">
					{outage.needs_you > 0 && overview && (
						<Section title="Send the missing ones again">
							<SendAgain
								which={{ outage: outage.id }}
								apps={overview.apps}
								to={[outage.app_id]}
							/>
						</Section>
					)}
					<Section title="Who and what">
						{outage.rows.length === 0 ? (
							<p>No event was held up.</p>
						) : (
							<>
								<p className="text-soft text-sm">
									{count(paid, "paid order")}
									{others > 0 && ` and ${count(others, "other event")}`}.
									"Delivered" means {outage.app} answered OK, not that the order
									exists there.
								</p>
								{outage.events > outage.rows.length && (
									<p className="text-soft text-sm">
										This shows the first {outage.rows.length.toLocaleString()}{" "}
										of {outage.events.toLocaleString()} events.
									</p>
								)}
								<Button onClick={() => download(outage)}>
									Download the list
								</Button>
								<ul className="panel divide-line divide-y px-5 py-2 sm:px-7">
									{outage.rows.map((row) => (
										<li key={row.id}>
											<EventLine event={row} status={rowStatus(row)} />
										</li>
									))}
								</ul>
							</>
						)}
					</Section>
				</div>
			</div>
		</Page>
	);
}

const isDownNow = (outage: Outage) =>
	outage.kind === "app_down" && !outage.recovered_at && !outage.settled_at;

/** The outage from start to end, only with times we saved. */
function moments(outage: Outage) {
	const { app, kind, rows, events, delivered } = outage;
	const all: Moment[] = [
		{
			key: "start",
			at: outage.started_at,
			fill: "waiting",
			isDown: isDownNow(outage),
			title:
				kind === "app_down"
					? `${app} stopped working`
					: `Some events started to fail at ${app}`,
		},
	];
	if (outage.recovered_at) {
		all.push({
			key: "back",
			at: outage.recovered_at,
			fill: "delivered",
			title:
				kind === "app_down" ? `${app} worked again` : "They stopped failing",
		});
	} else if (outage.settled_at) {
		all.push({
			key: "removed",
			at: outage.settled_at,
			fill: "unsent",
			title: `You removed ${app}`,
		});
	}
	// Only sure when we have every event here.
	if (events > 0 && delivered === events && rows.length === events) {
		all.push({
			key: "delivered",
			at: Math.max(...rows.map((row) => row.delivered_at ?? 0)),
			fill: "delivered",
			title: `All ${count(events, "event")} delivered`,
		});
	}
	all.sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
	if (isDownNow(outage)) {
		all.push({ key: "now", fill: "unsent", title: "Still down" });
	}
	return all;
}

/** The most blocks above the list. */
const BLOCKS = 100;

function HeldUp({ outage }: { outage: Outage }) {
	const rows = outage.rows
		.slice(0, BLOCKS)
		.toSorted((a, b) => a.received_at - b.received_at);
	return (
		<ol
			aria-hidden="true"
			className="grid grid-cols-10 gap-1.5 sm:grid-cols-[repeat(25,minmax(0,1fr))]"
		>
			{rows.map((row) => (
				<li key={row.id}>
					<Link
						to="/events/$id"
						params={{ id: row.id }}
						tabIndex={-1}
						title={`${who(row)}: ${deliveryStatus(row)}`}
						className={`block h-7 rounded-lg border-2 transition-colors duration-500 ${look(row.status === "delivered" ? "delivered" : row.status === "removed" ? "unsent" : "waiting", isDownNow(outage))}`}
					/>
				</li>
			))}
		</ol>
	);
}

function rowStatus(row: Outage["rows"][number]) {
	const text = deliveryStatus(row);
	return row.status === "delivered" && row.delivered_at
		? `Delivered ${time(row.delivered_at)}`
		: text[0]?.toUpperCase() + text.slice(1);
}

function download(outage: Outage) {
	downloadCsv(`outage-${outage.app}.csv`, [
		[
			"Customer",
			"Email",
			"Order",
			"Amount",
			"What",
			"Status",
			"Arrived",
			"Event ID",
		],
		...outage.rows.map((row) => [
			row.name,
			row.email,
			row.order_number,
			money(row.amount, row.currency),
			kind(row.type),
			deliveryStatus(row),
			new Date(row.received_at).toISOString(),
			row.event_id ?? row.id,
		]),
	]);
}
