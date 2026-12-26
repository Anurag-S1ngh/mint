import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { count, duration } from "@/lib/format";
import { client, orpc, queryClient } from "@/lib/orpc";
import { type App, isDown } from "@/lib/overview";
import { Button, Problem } from "./basics";
import { Checkbox } from "./field";
import { Icon } from "./icon";

type Which = { events: string[] } | { outage: string };
type Preview = Awaited<ReturnType<typeof client.previewReplay>>;

/** Chooses the apps, shows what would be sent, and only then sends it. */
export function SendAgain(props: {
	which: Which;
	apps: App[];
	/** Chosen at first. */
	to: string[];
	/** Still get all of it by themselves, so they can't be chosen. */
	waitingFor?: string[];
	onStarted?: () => void;
}) {
	const [picked, setPicked] = useState(props.to);
	const [waiting, open] = split(props.apps, (app) =>
		props.waitingFor?.includes(app.id),
	);
	const apps = picked.filter((id) => open.some((app) => app.id === id));
	const [includeDelivered, setIncludeDelivered] = useState(false);
	// One ID until something was started, so a double click starts it once.
	const [id, setId] = useState(() => crypto.randomUUID());
	const [started, setStarted] = useState<string>();

	const choice = { ...props.which, apps, includeDelivered };
	const preview = useQuery(
		orpc.previewReplay.queryOptions({
			input: { choice },
			enabled: apps.length > 0,
			placeholderData: (last) => last,
			// Always counted again: what is missing changes all the time.
			staleTime: 0,
			gcTime: 0,
		}),
	);
	const start = useMutation({
		mutationFn: (expected: number) =>
			client.startReplay({ id, choice, expected }),
		onSuccess: () => {
			setStarted(id);
			setId(crypto.randomUUID());
			props.onStarted?.();
		},
		onSettled: () => queryClient.invalidateQueries(),
	});
	const plan = apps.length > 0 ? preview.data : undefined;
	const down = open.filter((app) => apps.includes(app.id) && isDown(app));

	return (
		<div className="panel space-y-4 p-5 sm:p-7">
			{waiting.length > 0 && (
				<p className="text-sm">
					Still waiting for {waiting.map((app) => app.name).join(" and ")}. That
					sends by itself.
				</p>
			)}
			{open.length > 0 && (
				<fieldset>
					<legend className="font-medium">Send to</legend>
					<div className="flex flex-wrap gap-x-5">
						{open.map((app) => (
							<Checkbox
								key={app.id}
								checked={apps.includes(app.id)}
								onChange={(event) =>
									setPicked(
										event.target.checked
											? [...picked, app.id]
											: picked.filter((one) => one !== app.id),
									)
								}
							>
								{app.name}
							</Checkbox>
						))}
					</div>
				</fieldset>
			)}
			{"outage" in props.which && (
				<Checkbox
					checked={includeDelivered}
					onChange={(event) => setIncludeDelivered(event.target.checked)}
				>
					Also send those already delivered
				</Checkbox>
			)}
			{open.length > 0 && apps.length === 0 && (
				<p className="text-sm">Choose at least one app.</p>
			)}
			{apps.length > 0 && preview.isPending && (
				<p className="text-sm">Counting…</p>
			)}
			{plan && plan.total > 0 && down.length > 0 && <StillDown apps={down} />}
			{plan && <Plan plan={plan} isDown={down.length > 0} />}
			{plan && plan.total > 0 && !plan.tooMany && (
				<Button
					primary={down.length === 0}
					disabled={start.isPending || preview.isPlaceholderData}
					onClick={() => start.mutate(plan.total)}
				>
					<Icon name="send" />
					{start.isPending
						? "Starting…"
						: `Send ${count(plan.total, "event")} again`}
				</Button>
			)}
			<Problem error={apps.length > 0 ? preview.error : null} />
			<Problem error={start.error} />
			{started && <Progress id={started} apps={props.apps} />}
		</div>
	);
}

function split<T>(all: T[], test: (one: T) => boolean | undefined) {
	return [all.filter(test), all.filter((one) => !test(one))] as const;
}

/** Nothing gets lost by sending now, it only doesn't help yet. */
function StillDown({ apps }: { apps: App[] }) {
	const one = apps.length === 1;
	return (
		<p className="text-down font-medium">
			{apps.map((app) => app.name).join(" and ")} {one ? "is" : "are"} still
			down. Fix {one ? "it" : "them"} first. What you send now waits until{" "}
			{one ? "it works" : "they work"} again.
		</p>
	);
}

const tooMany = ({ total, most }: Preview) =>
	`That is ${count(total, "send")}. You can still send ${most.toLocaleString()} ${most < 1000 ? "today" : "at a time"}. Choose fewer.`;

function Plan({ plan, isDown }: { plan: Preview; isDown: boolean }) {
	return (
		<div className="space-y-1.5 text-sm">
			<ul>
				{plan.apps.map((app) => {
					const sends = app.neverDelivered + app.deliveredBefore;
					const notes = [
						app.deliveredBefore > 0 &&
							`${app.deliveredBefore.toLocaleString()} already delivered once`,
						app.leftOutDelivered > 0 &&
							`leaves out ${app.leftOutDelivered.toLocaleString()} already delivered`,
						app.leftOutWaiting > 0 &&
							`${app.leftOutWaiting.toLocaleString()} still waiting, sent without your help`,
						app.leftOutHeld > 0 &&
							`leaves out ${app.leftOutHeld.toLocaleString()} held`,
					].filter(Boolean);
					return (
						<li key={app.app}>
							{app.name}:{" "}
							{sends === 0 ? "nothing to send" : count(sends, "event")}
							{notes.length > 0 && ` (${notes.join(", ")})`}
						</li>
					);
				})}
			</ul>
			{plan.tooMany ? (
				<p className="font-medium">{tooMany(plan)}</p>
			) : (
				plan.total > 0 && (
					<p>
						{!isDown && `Takes about ${duration(plan.seconds * 1000)}. `}Same
						event ID as before, so an app that checks IDs won't handle one
						twice.
					</p>
				)
			)}
		</div>
	);
}

/** The most events in one go. */
const MOST = 1000;

/** Sends all that needs you at one app, without choosing anything first. */
export function SendNeeded({ app }: { app: App }) {
	// One ID until something was started, so a double click starts it once.
	const [id, setId] = useState(() => crypto.randomUUID());
	const [started, setStarted] = useState<string>();
	const replay = useReplay(started);
	const start = useMutation({
		mutationFn: async () => {
			const events = await client.eventIds({
				app: app.id,
				status: "needs_you",
			});
			if (events.length === 0) return false;
			const choice = { events, apps: [app.id], includeDelivered: false };
			const plan = await client.previewReplay({ choice });
			if (plan.total === 0) return false;
			if (plan.tooMany) throw new Error(tooMany(plan));
			await client.startReplay({ id, choice, expected: plan.total });
			return true;
		},
		onSuccess: (isStarted) => {
			if (!isStarted) return;
			setStarted(id);
			setId(crypto.randomUUID());
		},
		onSettled: () => queryClient.invalidateQueries(),
	});
	const parts = replay.data?.apps;
	// All arrived? Then this part goes away with the next look.
	const canSend =
		!started ||
		(parts?.every((one) => one.queued + one.trying === 0) &&
			parts.some((one) => one.needsYou + one.cancelled > 0));
	return (
		<>
			{canSend && (
				<Button
					primary={!app.failing_since}
					disabled={start.isPending}
					onClick={() => start.mutate()}
				>
					<Icon name="send" />
					{start.isPending
						? "Starting…"
						: `Send ${count(Math.min(app.needs_you, MOST), "event")} again`}
				</Button>
			)}
			<div className="order-last w-full empty:hidden" aria-live="polite">
				{start.data === false && (
					<p>
						They are on their way already. {app.name} gets them as soon as it
						works.
					</p>
				)}
				<Problem error={start.error} />
				{started && <Progress id={started} apps={[app]} />}
			</div>
		</>
	);
}

const useReplay = (id: string | undefined) =>
	useQuery(
		orpc.replay.queryOptions({
			input: { id: id ?? "" },
			enabled: id !== undefined,
			refetchInterval: ({ state }) =>
				state.data?.apps.some((app) => app.queued + app.trying > 0)
					? 1000
					: false,
		}),
	);

function Progress({ id, apps }: { id: string; apps: App[] }) {
	const replay = useReplay(id);
	const stop = useMutation(
		orpc.stopReplay.mutationOptions({
			onSettled: () => queryClient.invalidateQueries(),
		}),
	);
	const queued = replay.data?.apps.some((app) => app.queued > 0);
	return (
		<div className="space-y-2" aria-live="polite">
			{replay.data?.apps.map((app) => (
				<p key={app.app}>
					{apps.find((one) => one.id === app.app)?.name}: {app.delivered} of{" "}
					{app.total} delivered
					{app.trying > 0 && `, ${app.trying} being tried`}
					{app.queued > 0 && `, ${app.queued} to go`}
					{app.needsYou > 0 && `, ${app.needsYou} need you`}
					{app.cancelled > 0 && `, ${app.cancelled} not sent`}.
				</p>
			))}
			{queued && (
				<Button disabled={stop.isPending} onClick={() => stop.mutate({ id })}>
					Stop the rest
				</Button>
			)}
			<Problem error={replay.error ?? stop.error} />
		</div>
	);
}
