import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { count, duration } from "@/lib/format";
import { client, orpc, queryClient } from "@/lib/orpc";
import type { App } from "@/lib/overview";
import { Button, Problem } from "./basics";

type Which = { events: string[] } | { outage: string };
type Preview = Awaited<ReturnType<typeof client.previewReplay>>;

/** Chooses the apps, shows what would be sent, and only then sends it. */
export function SendAgain(props: {
	which: Which;
	apps: App[];
	/** Chosen at first. */
	to: string[];
}) {
	const [apps, setApps] = useState(props.to);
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
		},
		onSettled: () => queryClient.invalidateQueries(),
	});
	const plan = apps.length > 0 ? preview.data : undefined;

	return (
		<div className="space-y-3 rounded border border-neutral-300 p-3">
			<fieldset>
				<legend className="font-medium">Send to</legend>
				<div className="flex flex-wrap gap-x-5">
					{props.apps.map((app) => (
						<Check
							key={app.id}
							label={app.name}
							checked={apps.includes(app.id)}
							onChange={(on) =>
								setApps(
									on ? [...apps, app.id] : apps.filter((one) => one !== app.id),
								)
							}
						/>
					))}
				</div>
			</fieldset>
			{"outage" in props.which && (
				<Check
					label="Also send those already delivered"
					checked={includeDelivered}
					onChange={setIncludeDelivered}
				/>
			)}
			{apps.length === 0 && <p className="text-sm">Choose at least one app.</p>}
			{apps.length > 0 && preview.isPending && (
				<p className="text-sm">Counting…</p>
			)}
			{plan && <Plan plan={plan} />}
			{plan && plan.total > 0 && !plan.tooMany && (
				<Button
					disabled={start.isPending || preview.isPlaceholderData}
					onClick={() => start.mutate(plan.total)}
				>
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

function Check(props: {
	label: string;
	checked: boolean;
	onChange: (on: boolean) => void;
}) {
	return (
		<label className="flex min-h-11 items-center gap-2">
			<input
				type="checkbox"
				checked={props.checked}
				onChange={(event) => props.onChange(event.target.checked)}
			/>
			{props.label}
		</label>
	);
}

function Plan({ plan }: { plan: Preview }) {
	return (
		<div className="text-sm">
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
				<p className="text-red-700">
					That is {count(plan.total, "send")}. You can still send{" "}
					{plan.most.toLocaleString()}{" "}
					{plan.most < 1000 ? "today" : "at a time"}. Choose fewer.
				</p>
			) : (
				plan.total > 0 && (
					<p>
						Takes about {duration(plan.seconds * 1000)}. Same event ID as
						before, so an app that checks IDs won't handle one twice.
					</p>
				)
			)}
		</div>
	);
}

function Progress({ id, apps }: { id: string; apps: App[] }) {
	const replay = useQuery(
		orpc.replay.queryOptions({
			input: { id },
			refetchInterval: ({ state }) =>
				state.data?.apps.some((app) => app.queued + app.trying > 0)
					? 1000
					: false,
		}),
	);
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
