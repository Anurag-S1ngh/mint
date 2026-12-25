import {
	keepPreviousData,
	useInfiniteQuery,
	useMutation,
} from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";

import { Button, Page, Problem } from "@/components/basics";
import { EventLine, who } from "@/components/event-line";
import { SendAgain } from "@/components/send-again";
import { count } from "@/lib/format";
import { client, orpc } from "@/lib/orpc";
import { useOverview } from "@/lib/overview";
import { statusOf } from "@/lib/status";

const STATUSES = {
	waiting: "Waiting",
	needs_you: "Needs you",
	delivered: "Delivered",
	held: "Held",
};
const TIMES = {
	"15m": ["Last 15 minutes", 15 * 60_000],
	"1h": ["Last hour", 60 * 60_000],
	"24h": ["Last 24 hours", 24 * 60 * 60_000],
} as const;

type Filters = {
	text?: string;
	app?: string;
	status?: keyof typeof STATUSES;
	within?: keyof typeof TIMES;
};

const PAGE = 50;

export const Route = createFileRoute("/events/")({
	component: Events,
	// In the address, so a search can be bookmarked and "back" works.
	validateSearch: (from: Record<string, unknown>): Filters => {
		const text =
			from.text == null ? undefined : String(from.text).slice(0, 200);
		const { app, status, within } = from;
		return {
			text: text || undefined,
			app: typeof app === "string" ? app : undefined,
			status:
				String(status) in STATUSES ? (status as Filters["status"]) : undefined,
			within:
				String(within) in TIMES ? (within as Filters["within"]) : undefined,
		};
	},
});

function Events() {
	const filters = Route.useSearch();
	// A new search starts with nothing chosen.
	return (
		<Page name="Events" title="Events">
			<Search filters={filters} />
			<List key={JSON.stringify(filters)} filters={filters} />
		</Page>
	);
}

function Search({ filters }: { filters: Filters }) {
	const { data } = useOverview();
	const navigate = useNavigate();
	const change = (to: Filters) =>
		navigate({ to: "/events", search: { ...filters, ...to } });
	const [text, setText] = useState(filters.text ?? "");
	useEffect(() => setText(filters.text ?? ""), [filters.text]);
	return (
		<form
			className="space-y-3"
			onSubmit={(event) => {
				event.preventDefault();
				change({ text: text.trim() || undefined });
			}}
		>
			<div className="flex gap-2">
				<input
					type="search"
					aria-label="Search by customer, email, order or event ID"
					placeholder="Customer, email, order or event ID"
					className="min-h-11 min-w-0 flex-1 rounded border border-neutral-400 px-3"
					value={text}
					maxLength={200}
					onChange={(event) => setText(event.target.value)}
				/>
				<Button type="submit">Search</Button>
			</div>
			<div className="grid gap-2 sm:grid-cols-3">
				<Choose
					label="App"
					value={filters.app}
					options={[
						...(data?.apps ?? []).map((app): [string, string] => [
							app.id,
							app.name,
						]),
						...(data?.removedApps ?? []).map((app): [string, string] => [
							app.id,
							`${app.name} (removed)`,
						]),
					]}
					onChange={(app) => change({ app })}
				/>
				<Choose
					label="Status"
					value={filters.status}
					options={Object.entries(STATUSES)}
					onChange={(status) => change({ status: status as Filters["status"] })}
				/>
				<Choose
					label="Arrived"
					value={filters.within}
					options={Object.entries(TIMES).map(([id, [name]]) => [id, name])}
					onChange={(within) => change({ within: within as Filters["within"] })}
				/>
			</div>
		</form>
	);
}

function Choose(props: {
	label: string;
	value: string | undefined;
	options: [string, string][];
	onChange: (value: string | undefined) => void;
}) {
	return (
		<label className="flex items-center gap-2 text-sm">
			<span className="w-14 sm:w-auto">{props.label}</span>
			<select
				className="min-h-11 min-w-0 flex-1 rounded border border-neutral-400 px-2"
				value={props.value ?? ""}
				onChange={(event) => props.onChange(event.target.value || undefined)}
			>
				<option value="">Any</option>
				{props.options.map(([value, name]) => (
					<option key={value} value={value}>
						{name}
					</option>
				))}
			</select>
		</label>
	);
}

function List({ filters }: { filters: Filters }) {
	const { data: overview, interval, nameOf } = useOverview();
	const { text, app, status, within } = filters;
	const search = useMemo(
		() => ({
			text,
			app,
			status,
			from: within && Date.now() - TIMES[within][1],
		}),
		[text, app, status, within],
	);
	const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
	const events = useInfiniteQuery(
		orpc.events.infiniteOptions({
			input: (after: { received_at: number; id: string } | undefined) => ({
				...search,
				after,
			}),
			initialPageParam: undefined,
			getNextPageParam: (page) => {
				const last = page.length === PAGE ? page.at(-1) : undefined;
				return last && { received_at: last.received_at, id: last.id };
			},
			placeholderData: keepPreviousData,
			// Looking further back, new events would keep moving the list.
			refetchInterval: ({ state }) =>
				(state.data?.pages.length ?? 1) > 1 ? false : interval,
		}),
	);
	const all = useMutation({
		mutationFn: () => client.eventIds(search),
		onSuccess: (ids) => setChosen(new Set(ids)),
	});
	const shown = events.data?.pages.flat() ?? [];
	const filtered = Object.values(filters).some(Boolean);
	const isWaiting = (event: string, app: string) =>
		shown
			.find((one) => one.id === event)
			?.deliveries.some((one) => one.app === app && one.status === "waiting");
	const toggle = (id: string) => {
		const next = new Set(chosen);
		if (!next.delete(id)) next.add(id);
		setChosen(next);
	};

	if (events.isPending) return <p>Loading…</p>;
	if (events.error && shown.length === 0)
		return <Problem error={events.error} />;
	if (shown.length === 0) {
		return (
			<p>
				{filtered
					? "No event matches this."
					: "None yet. Send some from the test bench."}
			</p>
		);
	}
	return (
		<section aria-label="Events found" className="space-y-3">
			<Problem error={events.error} />
			<div className="flex flex-wrap items-center gap-2">
				<Button disabled={all.isPending} onClick={() => all.mutate()}>
					{filtered ? "Choose all matches" : "Choose all"}
				</Button>
				{chosen.size > 0 && (
					<Button onClick={() => setChosen(new Set())}>Choose none</Button>
				)}
				<p aria-live="polite" className="text-sm">
					{chosen.size > 0 && `${count(chosen.size, "event")} chosen.`}
					{chosen.size === 1000 && " That is the most at a time: the newest."}
				</p>
			</div>
			<Problem error={all.error} />
			{chosen.size > 0 && overview && (
				<SendAgain
					which={{ events: [...chosen] }}
					apps={overview.apps}
					to={app ? [app] : overview.apps.map((one) => one.id)}
					waitingFor={overview.apps
						.map((one) => one.id)
						.filter((id) => [...chosen].every((event) => isWaiting(event, id)))}
				/>
			)}
			{shown.some((event) =>
				event.deliveries.some((one) => one.status === "waiting"),
			) && (
				<p className="text-sm">
					Waiting events send by themselves as soon as the app works. You don't
					need to send them again.
				</p>
			)}
			<ul className="divide-y divide-neutral-200">
				{shown.map((event) => (
					<li key={event.id} className="flex items-start gap-1">
						<label className="flex size-11 shrink-0 items-center justify-center">
							<input
								type="checkbox"
								className="size-4"
								aria-label={`Choose ${who(event)}`}
								// We can't prove who sent it, so it can't be sent on.
								disabled={event.held === 1}
								checked={chosen.has(event.id)}
								onChange={() => toggle(event.id)}
							/>
						</label>
						<EventLine event={event} status={statusOf(event, nameOf)} />
					</li>
				))}
			</ul>
			{events.hasNextPage && (
				<Button
					disabled={events.isFetchingNextPage}
					onClick={() => events.fetchNextPage()}
				>
					{events.isFetchingNextPage ? "Loading…" : "Show older ones"}
				</Button>
			)}
			{(events.data?.pages.length ?? 0) > 1 && (
				<p className="text-sm">
					New events don't appear while you look further back.{" "}
					<button
						type="button"
						className="min-h-11 underline"
						onClick={() => events.refetch()}
					>
						Look again
					</button>
				</p>
			)}
		</section>
	);
}
