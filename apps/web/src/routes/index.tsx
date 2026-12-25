import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { Button, Problem } from "@/components/button";
import { client, isSignedOut, orpc, queryClient } from "@/utils/orpc";

export const Route = createFileRoute("/")({ component: Start });

const refresh = () => queryClient.invalidateQueries();

function Start() {
	const overview = useQuery(
		orpc.overview.queryOptions({
			// Often only while something is on its way: every look costs reads.
			refetchInterval: ({ state }) =>
				state.data?.apps.some((app) => app.waiting > 0) ? 2000 : 10_000,
		}),
	);
	if (isSignedOut(overview.error)) return <TryIt />;
	if (overview.data) return <Sandbox overview={overview.data} />;
	if (overview.error) return <Problem error={overview.error} />;
	return <p>Loading…</p>;
}

function TryIt() {
	const start = useMutation(orpc.start.mutationOptions({ onSuccess: refresh }));
	return (
		<section className="space-y-4">
			<p>
				Mint saves every webhook before it sends it on, so nothing is lost while
				your server is down.
			</p>
			<Button disabled={start.isPending} onClick={() => start.mutate({})}>
				{start.isPending ? "Setting it up…" : "Try the demo"}
			</Button>
			<p className="text-sm text-neutral-600">
				No account. You get a private sandbox with its own Stripe address and
				two test apps. It is deleted after 30 days without use.
			</p>
			<Problem error={start.error} />
		</section>
	);
}

type Overview = Awaited<ReturnType<typeof client.overview>>;

function Sandbox({ overview }: { overview: Overview }) {
	return (
		<>
			<section className="space-y-3">
				<h2 className="font-semibold">Test apps</h2>
				{overview.apps.map((app) => (
					<TestApp key={app.id} app={app} />
				))}
			</section>
			<SendEvents today={overview.today} />
			<LatestEvents overview={overview} />
			<section className="space-y-2">
				<h2 className="font-semibold">Your Stripe address</h2>
				<p className="font-mono text-sm break-all">{overview.stripe.address}</p>
				{overview.stripe.secret && (
					<p className="font-mono text-sm break-all">
						Signing secret: {overview.stripe.secret}
					</p>
				)}
			</section>
			<PrivateLink />
		</>
	);
}

const MODES = [
	["ok", "Succeed"],
	["fail", "Fail"],
	["slow", "Slow"],
] as const;

function TestApp({ app }: { app: Overview["apps"][number] }) {
	const setMode = useMutation(
		orpc.setMode.mutationOptions({ onSettled: refresh }),
	);
	const mode = setMode.isPending ? setMode.variables.mode : app.test_mode;
	const state = app.paused_at
		? "Paused: we try it once a minute"
		: app.failing_since
			? "Failing"
			: "Working";
	return (
		<fieldset className="rounded border border-neutral-300 p-3">
			<legend className="px-1 font-medium">{app.name}</legend>
			<p className="text-sm">
				{state}. {app.waiting} waiting
				{app.needs_you > 0 && `, ${app.needs_you} need you`}.
			</p>
			<div className="mt-1 flex flex-wrap gap-x-5">
				{MODES.map(([value, label]) => (
					<label key={value} className="flex min-h-11 items-center gap-2">
						<input
							type="radio"
							name={app.id}
							checked={mode === value}
							onChange={() => setMode.mutate({ app: app.id, mode: value })}
						/>
						{label}
					</label>
				))}
			</div>
			<Problem error={setMode.error} />
		</fieldset>
	);
}

/** In tens, one after the other, so each request stays small. */
async function sendEvents(count: number) {
	let saved = 0;
	while (saved < count) {
		const reply = await client.sendSamples({
			count: Math.min(10, count - saved),
		});
		saved += reply.saved.length;
		if (reply.error) throw new Error(`${saved} saved. ${reply.error}`);
	}
	return saved;
}

function SendEvents({ today }: { today: Overview["today"] }) {
	const send = useMutation({ mutationFn: sendEvents, onSettled: refresh });
	return (
		<section className="space-y-3">
			<h2 className="font-semibold">Send sample events</h2>
			<div className="flex flex-wrap gap-2">
				{[1, 10, 100].map((count) => (
					<Button
						key={count}
						disabled={send.isPending}
						onClick={() => send.mutate(count)}
					>
						Send {count}
					</Button>
				))}
			</div>
			<p aria-live="polite" className="text-sm">
				{send.isPending && "Sending… "}
				{send.isSuccess && `${send.data} saved. `}
				{today.events} of {today.most} events used today.
			</p>
			<Problem error={send.error} />
		</section>
	);
}

const STATUS = {
	delivered: "delivered",
	waiting: "waiting",
	needs_you: "needs you",
};

function LatestEvents({ overview }: { overview: Overview }) {
	const busy = overview.apps.some((app) => app.waiting > 0);
	const events = useQuery(
		orpc.events.queryOptions({
			input: {},
			refetchInterval: busy ? 2000 : 10_000,
		}),
	);
	const nameOf = (id: string) =>
		overview.apps.find((app) => app.id === id)?.name ?? "Deleted app";
	return (
		<section className="space-y-2">
			<h2 className="font-semibold">Latest events</h2>
			<Problem error={events.error} />
			{events.data?.length === 0 && <p>None yet.</p>}
			<ul className="divide-y divide-neutral-200 text-sm">
				{events.data?.slice(0, 10).map((event) => (
					<li key={event.id} className="py-2">
						<p className="font-mono break-all">{event.event_id ?? event.id}</p>
						<p>
							{new Date(event.received_at).toLocaleTimeString()}
							{event.held ? " · held: signature not confirmed" : ""}
							{event.deliveries.map(
								(d) =>
									` · ${nameOf(d.app)} ${STATUS[d.status]}, ${d.attempts} ${d.attempts === 1 ? "try" : "tries"}`,
							)}
						</p>
					</li>
				))}
			</ul>
		</section>
	);
}

function PrivateLink() {
	const [copied, setCopied] = useState(false);
	const make = useMutation(
		orpc.makeLink.mutationOptions({ onSuccess: () => setCopied(false) }),
	);
	const address =
		make.data && `${window.location.origin}/open#${make.data.key}`;
	return (
		<section className="space-y-3">
			<h2 className="font-semibold">Open this sandbox on your phone</h2>
			<p className="text-sm">
				Anyone with the private link can see and change this sandbox. Making a
				new link turns off the old one. Devices that already opened it stay in.
			</p>
			{address && (
				<p className="font-mono text-sm break-all select-all">{address}</p>
			)}
			<div className="flex flex-wrap gap-2">
				<Button disabled={make.isPending} onClick={() => make.mutate({})}>
					{address ? "Make a new link" : "Make a private link"}
				</Button>
				{address && (
					<Button
						onClick={async () => {
							await navigator.clipboard.writeText(address);
							setCopied(true);
						}}
					>
						{copied ? "Copied" : "Copy"}
					</Button>
				)}
			</div>
			<Problem error={make.error} />
		</section>
	);
}
