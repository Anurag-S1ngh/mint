import {
	keepPreviousData,
	useInfiniteQuery,
	useMutation,
} from "@tanstack/react-query";
import {
	createFileRoute,
	Link,
	useLocation,
	useNavigate,
} from "@tanstack/react-router";
import { ArrowRight, Search as Magnifier, X } from "lucide-react";
import {
	memo,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { BarKey, Dot, fillOf, Strip } from "@/components/bars";
import { Button, Page, Problem } from "@/components/basics";
import { Choose } from "@/components/choose";
import { type EventRow, who } from "@/components/event-line";
import { EventCells, EventList, STEP, usePlace } from "@/components/event-list";
import { Checkbox } from "@/components/field";
import { Icon } from "@/components/icon";
import { SendAgain } from "@/components/send-again";
import { chosenIn, forgetChosen, keepChosen } from "@/lib/chosen";
import { capital, count, day } from "@/lib/format";
import { client, orpc } from "@/lib/orpc";
import { BUSY, isAnyWaiting, isDown, useOverview } from "@/lib/overview";
import { onlyAt, type ShortStatus, shortStatus } from "@/lib/status";

/** With the colour of its bars. */
const STATUSES = {
	waiting: ["Waiting", "waiting"],
	needs_you: ["Needs you", "failed"],
	delivered: ["Delivered", "delivered"],
	held: ["Held", "unsent"],
} as const;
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
/** The most bars above the list. More say less. */
const BARS = 100;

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
			<div className="space-y-8 sm:space-y-10">
				<Search filters={filters} />
				<List key={JSON.stringify(filters)} filters={filters} />
			</div>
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
	const input = useRef<HTMLInputElement>(null);
	const row = useRef<HTMLDivElement>(null);
	const isAnyDown =
		data?.apps.some(
			(one) => isDown(one) && (!filters.app || one.id === filters.app),
		) ?? false;
	return (
		<form
			className="space-y-3"
			onSubmit={(event) => {
				event.preventDefault();
				change({ text: text.trim() || undefined });
			}}
		>
			<div className="bg-cream has-[input:focus-visible]:outline-blue flex h-13 items-center rounded-full pr-1.5 pl-4.5 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2">
				<Magnifier
					aria-hidden="true"
					className="text-soft pointer-events-none size-5 shrink-0"
				/>
				<input
					ref={input}
					type="search"
					aria-label="Search by customer, email, order or event ID"
					placeholder="Customer, email, order or event ID"
					className="placeholder:text-soft h-full min-w-0 flex-1 bg-transparent px-3 text-base text-ellipsis outline-none max-sm:placeholder:text-sm [&::-webkit-search-cancel-button]:hidden"
					value={text}
					maxLength={200}
					onChange={(event) => setText(event.target.value)}
				/>
				{text && (
					<button
						type="button"
						aria-label="Clear the search"
						className="text-soft hover:text-ink mr-1 grid size-10 shrink-0 cursor-pointer place-items-center rounded-full"
						onClick={() => {
							input.current?.focus();
							setText("");
							if (filters.text) change({ text: undefined });
						}}
					>
						<X aria-hidden="true" className="size-4.5" />
					</button>
				)}
				<button
					type="submit"
					aria-label="Search"
					className="pill pill-dark size-10 min-h-0 shrink-0 cursor-pointer px-0"
				>
					<ArrowRight
						aria-hidden="true"
						strokeWidth={2.25}
						className="size-5"
					/>
				</button>
			</div>
			{/* On a phone it goes on to the edges of the screen, and can be swiped. */}
			<div
				ref={row}
				className="flex items-center gap-2 max-sm:-mx-4 max-sm:[scrollbar-width:none] max-sm:overflow-x-auto max-sm:overscroll-x-contain max-sm:px-4 sm:flex-wrap sm:gap-y-0"
			>
				<Choose
					label="App"
					any="All apps"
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
					any="Any status"
					value={filters.status}
					options={Object.entries(STATUSES).map(([id, [name, fill]]) => [
						id,
						name,
						<Dot
							key={id}
							fill={fill}
							isDown={isAnyDown}
							className="size-2.5"
						/>,
					])}
					onChange={(status) => change({ status: status as Filters["status"] })}
				/>
				<Choose
					label="Arrived"
					any="Any time"
					value={filters.within}
					options={Object.entries(TIMES).map(([id, [name]]) => [id, name])}
					onChange={(within) => change({ within: within as Filters["within"] })}
				/>
				{(filters.app || filters.status || filters.within) && (
					<button
						type="button"
						className="text-soft hover:text-ink h-11 shrink-0 cursor-pointer rounded-full px-2.5 text-sm font-medium whitespace-nowrap outline-offset-[-4px]"
						onClick={() => {
							// This button goes away.
							row.current?.querySelector("button")?.focus();
							change({ app: undefined, status: undefined, within: undefined });
						}}
					>
						Clear all
					</button>
				)}
			</div>
		</form>
	);
}

type RowProps = {
	event: EventRow;
	status: ShortStatus[];
	downApps: ReadonlySet<string>;
	isChosen: boolean;
	onToggle: (id: string) => void;
};

/** The status is made again each time, mostly the same one. */
const isSame = (a: RowProps, b: RowProps) =>
	a.event === b.event &&
	a.isChosen === b.isChosen &&
	a.onToggle === b.onToggle &&
	JSON.stringify([a.status, ...a.downApps]) ===
		JSON.stringify([b.status, ...b.downApps]);

/** Only a row that changed is drawn again, the list can be long. */
const Row = memo(function Row(props: RowProps) {
	const { event, status, downApps } = props;
	return (
		<li className="has-checked:bg-blue/8 flex items-center gap-1 pl-1 sm:pl-3">
			<Checkbox
				className="flex size-11 shrink-0 items-center justify-center"
				aria-label={`Choose ${who(event)}`}
				// We can't prove who sent it, so it can't be sent on.
				disabled={event.held === 1}
				checked={props.isChosen}
				onChange={() => props.onToggle(event.id)}
			/>
			{/* Beside the checkbox: next to it a click opens nothing. */}
			<div className="relative flex min-w-0 flex-1 pr-4 sm:pr-6">
				<EventCells {...{ event, status, downApps }} />
			</div>
		</li>
	);
}, isSame);

function List({ filters }: { filters: Filters }) {
	const { data: overview, interval, nameOf } = useOverview();
	const { text, app, status, within } = filters;
	const entry = useLocation({ select: ({ state }) => state.__TSR_key ?? "" });
	const { rows, setRows, openedAt, goBack } = usePlace(entry);
	const search = useMemo(
		() => ({
			text,
			app,
			status,
			from: within && openedAt - TIMES[within][1],
		}),
		[text, app, status, within, openedAt],
	);
	const panel = useRef<HTMLDivElement>(null);
	const showing = useRef<HTMLParagraphElement>(null);
	const key = JSON.stringify(filters);
	const [chosen, setChosen] = useState(() => chosenIn(key));
	useEffect(() => keepChosen(key, chosen), [key, chosen]);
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
			refetchInterval: ({ state }) => {
				const pages = state.data?.pages ?? [];
				if (pages.length > 1) return false;
				return isAnyWaiting(pages[0]) ? BUSY : interval;
			},
		}),
	);
	const all = useMutation({
		mutationFn: () => client.eventIds(search),
		onSuccess: (ids) => setChosen(new Set(ids)),
	});
	const found = useMemo(() => events.data?.pages.flat() ?? [], [events.data]);
	// With an app chosen, all there is to see is about that app.
	const shown = useMemo(() => (app ? onlyAt(found, app) : found), [found, app]);
	const statusOf = (event: EventRow) =>
		shortStatus(event, nameOf, Boolean(app));
	const listed = shown.slice(0, rows);
	/** Only once all of them are here. */
	const total = events.hasNextPage ? undefined : shown.length;
	const isShort = rows > shown.length && events.hasNextPage;
	const { fetchNextPage, isFetching, isFetchNextPageError } = events;
	useEffect(() => {
		if (isShort && !isFetching && !isFetchNextPageError) fetchNextPage();
	}, [isShort, isFetching, isFetchNextPageError, fetchNextPage]);
	const isReady = !events.isPending && !isShort;
	// biome-ignore lint/correctness/useExhaustiveDependencies: once, when the rows are there
	useLayoutEffect(() => {
		if (isReady) goBack();
	}, [isReady]);
	const filtered = Object.values(filters).some(Boolean);
	const isWaiting = (event: string, app: string) =>
		found
			.find((one) => one.id === event)
			?.deliveries.some((one) => one.app === app && one.status === "waiting");
	const downApps = new Set(
		overview?.apps
			.filter((one) => isDown(one) && (!app || one.id === app))
			.map((one) => one.id) ?? [],
	);
	const some = (status: "waiting" | "needs_you") =>
		shown.some((event) =>
			event.deliveries.some((one) => one.status === status),
		);
	const waitsForDown = (event: EventRow) =>
		event.deliveries.some(
			(one) => one.status === "waiting" && downApps.has(one.app),
		);
	const bars = shown
		.slice(0, BARS)
		.map((event) => ({
			id: event.id,
			name: who(event),
			fill: fillOf(event),
			isDown: waitsForDown(event),
			status: statusOf(event)
				.map(({ name, text }) => (name ? `${name} ${text}` : capital(text)))
				.join(" · "),
		}))
		.reverse();
	const toggle = useCallback(
		(id: string) =>
			setChosen((chosen) => {
				const next = new Set(chosen);
				if (!next.delete(id)) next.add(id);
				return next;
			}),
		[],
	);

	const isHidden = (id: string) => !listed.some((event) => event.id === id);
	const hidden = [...chosen].filter(isHidden).length;
	/** Held ones can't be sent, so they can't be chosen. */
	const canChoose = total && shown.filter((event) => !event.held).length;
	const what = filtered ? ["match", "matches"] : ["event", "events"];
	const chooseAll =
		canChoose && canChoose > 1
			? `Choose all ${canChoose} ${what[1]}`
			: `Choose every ${what[0]}`;

	if (events.isPending) return <p>Loading…</p>;
	if (events.error && shown.length === 0)
		return <Problem error={events.error} />;
	if (shown.length === 0) {
		return (
			<div className="space-y-4">
				<p>
					{filtered
						? "No event matches this."
						: "None yet. Send some from the test bench."}
				</p>
				{filtered && (
					<Link to="/events" search={{}} className="pill pill-cream">
						Clear filters
					</Link>
				)}
			</div>
		);
	}
	return (
		<section aria-label="Events found" className="space-y-8">
			<Problem error={events.error} />
			<div className="space-y-4">
				<BarKey
					isDown={downApps.size > 0}
					needsYou={some("needs_you")}
					waiting={some("waiting")}
					hasUnsent={bars.some((one) => one.fill === "unsent")}
				/>
				<Strip bars={bars} />
				{some("waiting") && (
					<p className="text-soft text-sm">
						Waiting events send by themselves as soon as the app works. You
						don't need to send them again.
					</p>
				)}
			</div>
			<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
				<Button
					disabled={all.isPending || canChoose === 0}
					onClick={() => all.mutate()}
				>
					{chooseAll}
				</Button>
				{canChoose !== 0 && listed.length !== total && chosen.size < 1000 && (
					<p className="text-soft text-sm">
						This also chooses the ones not shown yet.
					</p>
				)}
				{chosen.size === 1000 && (
					<p className="text-sm">That is the most at a time: the newest.</p>
				)}
			</div>
			<Problem error={all.error} />
			{chosen.size > 0 && overview && (
				<div ref={panel} tabIndex={-1} className="scroll-mt-4">
					<SendAgain
						which={{ events: [...chosen] }}
						onStarted={forgetChosen}
						apps={overview.apps}
						to={app ? [app] : overview.apps.map((one) => one.id)}
						waitingFor={overview.apps
							.map((one) => one.id)
							.filter((id) =>
								[...chosen].every((event) => isWaiting(event, id)),
							)}
					/>
				</div>
			)}
			{byDay(listed).map(({ name, events }) => (
				<section key={name} className="space-y-5">
					<h2 className="heading text-xl">{name}</h2>
					<EventList>
						{events.map((event) => (
							<Row
								key={event.id}
								event={event}
								status={statusOf(event)}
								downApps={downApps}
								isChosen={chosen.has(event.id)}
								onToggle={toggle}
							/>
						))}
					</EventList>
				</section>
			))}
			{(shown.length > STEP || events.hasNextPage) && (
				<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
					{listed.length !== total && (
						<Button
							disabled={events.isFetchingNextPage}
							onClick={() => {
								if (isShort) return fetchNextPage();
								setRows(rows + STEP);
								// Without the button, the keyboard would start at the top again.
								if (total && total <= rows + STEP) showing.current?.focus();
							}}
						>
							{events.isFetchingNextPage
								? "Loading…"
								: `Show ${total ? Math.min(STEP, total - rows) : STEP} more`}
						</Button>
					)}
					<p
						ref={showing}
						tabIndex={-1}
						aria-live="polite"
						className="text-soft text-sm outline-none"
					>
						{total
							? `Showing ${listed.length} of ${total}`
							: `Showing the newest ${listed.length}`}
					</p>
				</div>
			)}
			{(events.data?.pages.length ?? 0) > 1 && (
				<p className="text-sm">
					New events don't appear while you look further back.{" "}
					<button
						type="button"
						className="link min-h-11"
						onClick={() => events.refetch()}
					>
						Look again
					</button>
				</p>
			)}
			{/* Always in reach, however far down the list someone chooses. */}
			<div aria-live="polite" className="sticky bottom-3 z-10">
				{chosen.size > 0 && (
					<div className="shadow-soft border-line mx-auto flex w-fit items-center gap-2 rounded-full border bg-white p-2 pl-5">
						<p className="mr-2 font-medium whitespace-nowrap">
							{chosen.size.toLocaleString()} chosen
							{hidden > 0 && (
								<span className="text-soft hidden font-normal sm:inline">
									, {hidden.toLocaleString()} not shown
								</span>
							)}
						</p>
						<Button onClick={() => setChosen(new Set())}>Clear</Button>
						<Button
							primary
							onClick={() => {
								panel.current?.scrollIntoView({ block: "start" });
								panel.current?.focus({ preventScroll: true });
							}}
						>
							<Icon name="send" />
							Send again
						</Button>
					</div>
				)}
			</div>
		</section>
	);
}

/** The list is newest first already, so each day is one run of events. */
function byDay(events: EventRow[]) {
	const now = Date.now();
	const days: { name: string; events: EventRow[] }[] = [];
	for (const event of events) {
		const name = day(event.received_at, now);
		const last = days.at(-1);
		if (last?.name === name) last.events.push(event);
		else days.push({ name, events: [event] });
	}
	return days;
}
