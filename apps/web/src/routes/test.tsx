import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BarKey, Bars } from "@/components/bars";
import {
	Button,
	Code,
	Copy,
	Page,
	Problem,
	Section,
	Setting,
} from "@/components/basics";
import { FirstSteps, WhatNow } from "@/components/first-steps";
import { Icon } from "@/components/icon";
import { SpeedSwitch } from "@/components/speed";
import { modeId, SEND_ID } from "@/lib/first-steps";
import { count, duration } from "@/lib/format";
import { usePointed } from "@/lib/motion";
import { client, orpc, queryClient } from "@/lib/orpc";
import {
	type App,
	isDown,
	type Overview,
	useLatest,
	useOverview,
} from "@/lib/overview";
import { useSave } from "@/lib/save";

export const Route = createFileRoute("/test")({ component: TestBench });

const refresh = () => queryClient.invalidateQueries();

function TestBench() {
	const { data } = useOverview();
	const events = useLatest();
	usePointed(Boolean(data));
	if (!data) return null;
	const testApps = data.apps.filter((app) => app.test_mode);
	return (
		<Page
			name="Test bench"
			title="Break an app, send events, watch them arrive"
		>
			<FirstSteps />
			<Section title="Your test apps">
				{(events.data?.length ?? 0) > 0 && (
					<BarKey
						isDown={testApps.some(isDown)}
						needsYou={testApps.some((app) => app.needs_you > 0)}
						waiting={testApps.some((app) => app.waiting > 0)}
					/>
				)}
				<div className="panel divide-line divide-y">
					{testApps.map((app) => (
						<TestApp key={app.id} app={app} />
					))}
					<Send today={data.today} />
				</div>
				<div className="text-soft grid gap-x-10 gap-y-3 pt-1 text-sm sm:grid-cols-2">
					<p>
						Too slow counts as a failure: the app takes 12 seconds to answer,
						and we only wait {duration(data.waits.replyWithin)}. We can't know
						whether it got the event, so we send it again.
					</p>
					<p>
						A change counts from the very next event. After 2 hours an app goes
						back to succeed.
					</p>
				</div>
			</Section>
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

type Mode = (typeof MODES)[number][0];

function TestApp({ app }: { app: App }) {
	const { save, saving, problem } = useSave({
		name: `mode of ${app.id}`,
		save: (mode: Mode) => client.setMode({ app: app.id, mode }),
		queryKey: orpc.overview.queryKey(),
		keep: (mode) =>
			queryClient.setQueryData(
				orpc.overview.queryKey(),
				(overview) =>
					overview && {
						...overview,
						apps: overview.apps.map((one) =>
							one.id === app.id ? { ...one, test_mode: mode } : one,
						),
					},
			),
		couldNot: (mode) =>
			`We couldn't switch ${app.name} to "${Object.fromEntries(MODES)[mode]}"`,
	});
	const events = useLatest();
	const mode = saving.at(-1) ?? app.test_mode;
	return (
		<fieldset className="min-w-0 space-y-5 p-5 sm:p-7">
			<legend className="sr-only">{app.name}</legend>
			<div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
				<div>
					<h3 className="heading text-xl">{app.name}</h3>
					<p
						className={`mt-1 text-sm ${isDown(app) ? "text-down font-medium" : "text-soft"}`}
						aria-live="polite"
					>
						{app.paused_at ? "Down" : app.failing_since ? "Failing" : "Working"}
						. {app.waiting} waiting
						{app.failing_since &&
							app.waiting > 0 &&
							", sent as soon as it works"}
						{app.needs_you > 0 && `, ${app.needs_you} need you`}.
					</p>
				</div>
				<div className="flex rounded-full bg-white p-1">
					{MODES.map(([value, label]) => (
						<label
							key={value}
							className="has-checked:bg-night has-focus-visible:outline-blue text-soft flex min-h-11 cursor-pointer items-center rounded-full px-3 font-medium whitespace-nowrap has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 sm:px-4"
						>
							<input
								id={modeId(app.id, value)}
								type="radio"
								className="sr-only"
								name={app.id}
								checked={mode === value}
								onChange={() => save(value)}
							/>
							{label}
						</label>
					))}
				</div>
			</div>
			{events.data && (
				<Bars app={app.id} events={events.data} isDown={isDown(app)} />
			)}
			<WhatNow app={app} />
			<Problem error={problem} />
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
	return { saved, took: Date.now() - started };
}

/** The last row of the card, so what is sent can be seen to arrive above it. */
function Send({ today }: { today: Overview["today"] }) {
	const send = useMutation({ mutationFn: sendEvents, onSettled: refresh });
	return (
		<div className="space-y-4 p-5 sm:p-7">
			<div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
				<h3 className="heading text-xl">Send made-up orders</h3>
				<div className="flex flex-wrap gap-2 max-sm:w-full max-sm:*:grow max-sm:*:px-2">
					{[1, 10, 100].map((number) => (
						<Button
							key={number}
							id={number === 10 ? SEND_ID : undefined}
							// What the steps above ask for.
							primary={number === 10}
							disabled={send.isPending}
							onClick={() => send.mutate(number)}
						>
							{number === 10 && <Icon name="send" />}
							Send {number}
						</Button>
					))}
				</div>
			</div>
			<p aria-live="polite" className="empty:sr-only">
				{send.isPending && "Sending…"}
				{send.data && (
					<>
						{count(send.data.saved, "event")} saved in{" "}
						{send.data.took.toLocaleString()} ms.{" "}
						<Link to="/events" className="link">
							See them
						</Link>
					</>
				)}
			</p>
			<Problem error={send.error} />
			<p className="text-soft max-w-2xl text-sm">
				Signed like real Stripe events, from different customers. About one in
				six is messy: no name, no customer, or very long. {today.events} of{" "}
				{today.most} events used today.
			</p>
		</div>
	);
}

function Curl({ address }: { address: string }) {
	const one = `curl -X POST '${address}'`;
	const hundred = `curl -s -Z --parallel-max 10 -X POST -o /dev/null -w '%{http_code} ' '${address}?n=[1-100]'`;
	return (
		<Setting
			title="Send from your terminal"
			about={
				<>
					<p>
						No signature needed. These are marked as tests and only go to your
						test apps. Anyone with this address can send to it.
					</p>
					<p>
						To send your own event, add{" "}
						<code className="break-all">
							-d '{'{"id":"evt_1","any":"JSON"}'}'
						</code>{" "}
						to the first one.
					</p>
				</>
			}
		>
			<div className="space-y-8">
				<Command title="One made-up order" text={one} />
				<Command title="100 at once, each answered with 200" text={hundred} />
			</div>
		</Setting>
	);
}

function Command({ title, text }: { title: string; text: string }) {
	return (
		<div className="space-y-3">
			<p className="font-medium">{title}</p>
			<Code>{text}</Code>
			<Copy text={text} />
		</div>
	);
}
