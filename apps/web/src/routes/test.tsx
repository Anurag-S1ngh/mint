import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { Button, Copy, Page, Problem, Section } from "@/components/basics";
import { FirstSteps } from "@/components/first-steps";
import { SpeedSwitch } from "@/components/speed";
import { count, duration } from "@/lib/format";
import { client, orpc, queryClient } from "@/lib/orpc";
import { type App, type Overview, useOverview } from "@/lib/overview";

export const Route = createFileRoute("/test")({ component: TestBench });

const refresh = () => queryClient.invalidateQueries();

function TestBench() {
	const { data } = useOverview();
	if (!data) return null;
	return (
		<Page
			name="Test bench"
			title="Break an app, send events, watch them arrive"
		>
			<FirstSteps />
			<Section title="Your test apps">
				{data.apps
					.filter((app) => app.test_mode)
					.map((app) => (
						<TestApp key={app.id} app={app} />
					))}
				<p className="text-sm">
					Too slow counts as a failure: the app takes 12 seconds to answer, and
					we only wait {duration(data.waits.replyWithin)}. We can't know whether
					it got the event, so we send it again.
				</p>
				<p className="text-sm">
					A change counts from the very next event. After 2 hours an app goes
					back to succeed.
				</p>
			</Section>
			<Send today={data.today} />
			<SpeedSwitch overview={data} />
			{data.testAddress && <Curl address={data.testAddress} />}
		</Page>
	);
}

const MODES = [
	["ok", "Succeed"],
	["fail", "Fail"],
	["slow", "Too slow"],
] as const;

function TestApp({ app }: { app: App }) {
	const setMode = useMutation(
		orpc.setMode.mutationOptions({ onSettled: refresh }),
	);
	const mode = setMode.isPending ? setMode.variables.mode : app.test_mode;
	return (
		<fieldset className="rounded border border-neutral-300 p-3">
			<legend className="px-1 font-medium">{app.name}</legend>
			<p className="text-sm" aria-live="polite">
				{app.paused_at ? "Down" : app.failing_since ? "Failing" : "Working"}.{" "}
				{app.waiting} waiting
				{app.failing_since && app.waiting > 0 && ", sent as soon as it works"}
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
async function sendEvents(number: number) {
	const started = Date.now();
	let saved = 0;
	while (saved < number) {
		const reply = await client.sendSamples({
			count: Math.min(10, number - saved),
		});
		saved += reply.saved.length;
		if (reply.error) throw new Error(`${saved} saved. ${reply.error}`);
	}
	return { saved, seconds: (Date.now() - started) / 1000 };
}

function Send({ today }: { today: Overview["today"] }) {
	const send = useMutation({ mutationFn: sendEvents, onSettled: refresh });
	return (
		<Section title="Send made-up orders">
			<div className="flex flex-wrap gap-2">
				{[1, 10, 100].map((number) => (
					<Button
						key={number}
						disabled={send.isPending}
						onClick={() => send.mutate(number)}
					>
						Send {number}
					</Button>
				))}
			</div>
			<p aria-live="polite">
				{send.isPending && "Sending…"}
				{send.data && (
					<>
						{count(send.data.saved, "event")} saved in{" "}
						{send.data.seconds.toFixed(1)} seconds.{" "}
						<Link to="/events" className="underline">
							See them
						</Link>
					</>
				)}
			</p>
			<Problem error={send.error} />
			<p className="text-sm">
				Signed like real Stripe events, from different customers. About one in
				six is messy: no name, no customer, or very long. {today.events} of{" "}
				{today.most} events used today.
			</p>
		</Section>
	);
}

function Curl({ address }: { address: string }) {
	const one = `curl -X POST '${address}'`;
	const hundred = `curl -s -Z --parallel-max 10 -X POST -o /dev/null -w '%{http_code} ' '${address}?n=[1-100]'`;
	return (
		<Section title="Send from your terminal">
			<p className="text-sm">
				No signature needed. These are marked as tests and only go to your test
				apps. Anyone with this address can send to it.
			</p>
			<Command title="One made-up order" text={one} />
			<Command title="100 at once, each answered with 200" text={hundred} />
			<p className="text-sm">
				To send your own event, add{" "}
				<code className="break-all">-d '{'{"id":"evt_1","any":"JSON"}'}'</code>{" "}
				to the first one.
			</p>
		</Section>
	);
}

function Command({ title, text }: { title: string; text: string }) {
	return (
		<div className="space-y-2">
			<p className="font-medium">{title}</p>
			<pre className="rounded border border-neutral-300 p-3 text-sm break-all whitespace-pre-wrap select-all">
				{text}
			</pre>
			<Copy text={text} />
		</div>
	);
}
