import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { Button, Page, Problem, Section } from "@/components/basics";
import { EventLine } from "@/components/event-line";
import { SendAgain } from "@/components/send-again";
import { downloadCsv } from "@/lib/csv";
import { count, kind, money, time, useNow } from "@/lib/format";
import { type client, orpc } from "@/lib/orpc";
import { useOverview } from "@/lib/overview";
import { deliveryStatus, whatHappened } from "@/lib/status";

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
				<Link className="underline" to="/outages">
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
		<Page name={`Outage of ${outage.app}`} title={headline(outage)}>
			{outage.sped_up === 1 && (
				<p className="rounded border border-neutral-900 p-3">
					This was a test with time sped up. The waits were much shorter than
					normal.
				</p>
			)}
			<div className="space-y-1">
				<p>
					{progress(outage)}
					{outage.waiting > 0 && " The waiting ones send by themselves."}
				</p>
				<p className="text-sm text-neutral-600">
					{whatHappened(outage, now)}, from {time(outage.started_at)}
					{outage.recovered_at && ` to ${time(outage.recovered_at)}`}.
				</p>
			</div>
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
						<Button onClick={() => download(outage)}>Download the list</Button>
						<p className="text-sm">
							{count(paid, "paid order")}
							{others > 0 && ` and ${count(others, "other event")}`}.
							"Delivered" means {outage.app} answered OK, not that the order
							exists there.
						</p>
						{outage.events > outage.rows.length && (
							<p className="text-sm">
								This shows the first {outage.rows.length.toLocaleString()} of{" "}
								{outage.events.toLocaleString()} events.
							</p>
						)}
						<ul className="divide-y divide-neutral-200">
							{outage.rows.map((row) => (
								<li key={row.id}>
									<EventLine event={row} status={rowStatus(row)} />
								</li>
							))}
						</ul>
					</>
				)}
			</Section>
		</Page>
	);
}

function headline({ kind, customers, events, app, ...outage }: Outage) {
	if (kind === "stuck_events") {
		return `${count(events, "event")} kept failing at ${app}.`;
	}
	const over = outage.recovered_at ?? outage.settled_at;
	const down = over ? "was down" : "is down";
	return customers > 0
		? `${count(customers, "customer")} paid while ${app} ${down}.`
		: `${count(events, "event")} held up while ${app} ${down}.`;
}

function progress({ events, delivered, waiting, needs_you, removed }: Outage) {
	if (events > 0 && delivered === events) {
		return `All ${count(events, "event")} are delivered now.`;
	}
	const rest = [
		waiting > 0 && `${waiting} waiting`,
		needs_you > 0 && `${needs_you} ${needs_you === 1 ? "needs" : "need"} you`,
		removed > 0 && `${removed} not, because you removed the app`,
	].filter(Boolean);
	return `${delivered} of ${count(events, "event")} delivered${rest.length > 0 ? `, ${rest.join(", ")}` : ""}.`;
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
