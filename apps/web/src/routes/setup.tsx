import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import {
	Button,
	Code,
	Copy,
	Page,
	Problem,
	Setting,
} from "@/components/basics";
import { Checkbox, Form, Input } from "@/components/field";
import { OwnApps } from "@/components/own-apps";
import { count, duration, size, time, useNow } from "@/lib/format";
import { usePointed } from "@/lib/motion";
import { ALERT_ADDRESS } from "@/lib/now";
import { client, orpc, queryClient } from "@/lib/orpc";
import { type App, type Overview, useOverview } from "@/lib/overview";
import { useSave } from "@/lib/save";
import { HELD_REASONS } from "@/lib/status";

export const Route = createFileRoute("/setup")({ component: Setup });

type SetupData = Awaited<ReturnType<typeof client.setup>>;

const refresh = () => queryClient.invalidateQueries();

function Setup() {
	const { data: overview, interval } = useOverview();
	const { data: setup, error } = useQuery(
		orpc.setup.queryOptions({ refetchInterval: interval }),
	);
	usePointed(Boolean(overview && setup));
	if (!overview) return null;
	return (
		<Page
			name="Setup"
			title="Setup"
			below={
				<p className="text-lg">
					{setup ? <Arriving setup={setup} /> : !error && "Loading…"}
				</p>
			}
			isPageName
		>
			<Problem error={error} />
			<StripeAddress stripe={overview.stripe} />
			<Secret stripe={overview.stripe} />
			<Held />
			{setup && <Alerts channel={setup.channel} />}
			{setup && <OwnApps setup={setup} apps={overview.apps} />}
			{setup && <Senders apps={overview.apps} chosen={setup.chosen} />}
			<PrivateLink />
		</Page>
	);
}

/** On its own, so the clock doesn't draw all the forms again every second. */
function Arriving({ setup: { last } }: { setup: SetupData }) {
	const now = useNow();
	if (!last) return "Nothing has arrived from Stripe yet.";
	const ago = duration(now - last.received_at);
	return last.held
		? `The last Stripe event arrived ${ago} ago, but we couldn't confirm it. Check the signing secret.`
		: `Stripe events are arriving. The last one came ${ago} ago.`;
}

function StripeAddress({ stripe }: { stripe: Overview["stripe"] }) {
	if (!stripe.address) return null;
	return (
		<Setting
			title="Your Stripe address"
			about={
				<p>
					In Stripe, add this as a webhook endpoint. The orders you send from
					the test bench arrive here too.
				</p>
			}
		>
			<div className="space-y-3">
				<Code>{stripe.address}</Code>
				<Copy text={stripe.address} />
			</div>
		</Setting>
	);
}

function Secret({ stripe }: { stripe: Overview["stripe"] }) {
	const [secret, setSecret] = useState("");
	const save = useMutation(
		orpc.setSecret.mutationOptions({
			onSuccess: () => setSecret(""),
			onSettled: refresh,
		}),
	);
	return (
		<Setting
			title="Signing secret"
			about={
				<p>
					It proves that an event really comes from Stripe. Stripe shows it next
					to the endpoint.
				</p>
			}
		>
			{stripe.secret ? (
				<div className="space-y-2">
					<p>For now we made one up:</p>
					<Code>{stripe.secret}</Code>
				</div>
			) : (
				<p className="text-sm">Yours is saved. We don't show it again.</p>
			)}
			<Form
				button={save.isPending ? "Saving…" : "Save the secret"}
				disabled={save.isPending}
				onSubmit={() => save.mutate({ secret: secret.trim() })}
			>
				<Input
					label="New signing secret"
					value={secret}
					onChange={setSecret}
					pattern="\s*whsec_\S+\s*"
					hint="It starts with whsec_"
				/>
			</Form>
			<p aria-live="polite" className="empty:sr-only">
				{save.data &&
					"Saved. We check held events again now and deliver the good ones."}
			</p>
			<Problem error={save.error} />
		</Setting>
	);
}

function Held() {
	const { interval } = useOverview();
	const held = useQuery(orpc.held.queryOptions({ refetchInterval: interval }));
	const sendWrong = useMutation(
		orpc.sendWrong.mutationOptions({ onSettled: refresh }),
	);
	const events = held.data ?? [];
	return (
		<Setting
			title="Held events"
			about={
				<p>
					When a signature doesn't match, we keep the event but don't send it
					on. Once the secret is right, the good ones go out by themselves,
					once.
				</p>
			}
		>
			<Problem error={held.error} />
			{held.data && events.length === 0 && <p>None are held.</p>}
			{events.length > 0 && (
				<>
					<p>
						{count(events.length, "event is", "events are")} held. If Stripe
						sent {events.length === 1 ? "it" : "them"}, save the right secret
						above.
					</p>
					<ul className="panel divide-line divide-y px-5">
						{events.slice(0, 10).map((event) => (
							<li key={event.id} className="space-y-1 py-3.5">
								<Link
									to="/events/$id"
									params={{ id: event.id }}
									className="link break-all"
								>
									{event.event_id ?? "No ID"}
								</Link>
								<p className="text-sm">
									{time(event.received_at)} · {size(event.held_size ?? 0)} ·{" "}
									{event.checking
										? "Checking it again"
										: `Held: ${HELD_REASONS[event.held_reason ?? ""] ?? "not confirmed"}`}
								</p>
							</li>
						))}
					</ul>
					{events.length > 10 && (
						<Link
							to="/events"
							search={{ status: "held" }}
							className="link flex min-h-11 items-center"
						>
							See all {events.length.toLocaleString()}
						</Link>
					)}
					<DeleteHeld ids={events.slice(0, 1000).map((event) => event.id)} />
				</>
			)}
			<div className="space-y-3">
				<p className="text-sm">
					To try this, send an order signed with another secret.
				</p>
				<Button
					disabled={sendWrong.isPending}
					onClick={() => sendWrong.mutate({})}
				>
					{sendWrong.isPending ? "Sending…" : "Send one we can't confirm"}
				</Button>
				{sendWrong.data && !sendWrong.data.error && (
					<div aria-live="polite" className="space-y-3">
						<p>It is held. Save this secret above and it gets delivered:</p>
						<Code>{sendWrong.data.secret}</Code>
						<Copy text={sendWrong.data.secret} />
					</div>
				)}
				<Problem error={sendWrong.error ?? asError(sendWrong.data?.error)} />
			</div>
		</Setting>
	);
}

/** Asks first: this is the only thing here that loses events. */
function DeleteHeld({ ids }: { ids: string[] }) {
	// What was on the page when asked, so nothing that arrives later is deleted.
	const [asked, setAsked] = useState<string[] | null>(null);
	const clear = useMutation(
		orpc.clearHeld.mutationOptions({
			onSettled: () => {
				setAsked(null);
				refresh();
			},
		}),
	);
	const what = (number: number) => count(number, "held event");
	return (
		<div className="space-y-3">
			{asked ? (
				<>
					<p>
						Delete {what(asked.length)} for good? This can't be undone. Only do
						this if they aren't from Stripe.
					</p>
					<div className="flex flex-wrap gap-2">
						<Button
							disabled={clear.isPending}
							onClick={() => clear.mutate({ ids: asked })}
						>
							Delete for good
						</Button>
						<Button autoFocus onClick={() => setAsked(null)}>
							Keep them
						</Button>
					</div>
				</>
			) : (
				<Button onClick={() => setAsked(ids)}>Delete {what(ids.length)}</Button>
			)}
			<Problem error={clear.error} />
		</div>
	);
}

function Alerts({ channel }: { channel: string | null }) {
	const [url, setUrl] = useState("");
	const { data: overview, interval } = useOverview();
	const save = useMutation(
		orpc.setAlertChannel.mutationOptions({
			onSuccess: () => setUrl(""),
			onSettled: refresh,
		}),
	);
	const alerts = useQuery(
		orpc.alerts.queryOptions({ refetchInterval: interval }),
	);
	if (!overview) return null;
	const { alertAfter, remindAfter } = overview.waits;
	return (
		<Setting
			title="Alerts"
			about={
				<p>
					You get one when an app has been failing for {duration(alertAfter)}, a
					reminder after {duration(remindAfter)}, and one when it works again.
				</p>
			}
		>
			<p>
				{channel
					? `Alerts go to your ${channel}.`
					: "No Slack or Discord is connected, so alerts only show here."}
			</p>
			<Form
				button={save.isPending ? "Trying it…" : "Send a test and save"}
				disabled={save.isPending}
				onSubmit={() => save.mutate({ url: url.trim() })}
			>
				<Input
					id={ALERT_ADDRESS}
					label={channel ? "Another webhook address" : "Webhook address"}
					value={url}
					onChange={setUrl}
					type="url"
					pattern="\s*https://(hooks\.slack\.com/services|discord(app)?\.com/api/webhooks)/\S+\s*"
					hint="From Slack or Discord. We post a test message there before saving it."
				/>
			</Form>
			{channel && (
				<Button
					disabled={save.isPending}
					onClick={() => save.mutate({ url: null })}
				>
					Turn off {channel}
				</Button>
			)}
			<p aria-live="polite" className="empty:sr-only">
				{save.data &&
					(save.data.on ? "Saved. The test message is there." : "Turned off.")}
			</p>
			<Problem error={save.error} />
			<div className="space-y-2 pt-3">
				<h3 className="font-medium">Latest alerts</h3>
				<Problem error={alerts.error} />
				{alerts.data?.length === 0 && <p className="text-sm">None yet.</p>}
				{alerts.data && alerts.data.length > 0 && (
					<ul className="panel divide-line divide-y px-5">
						{alerts.data.slice(0, 10).map((alert) => (
							<li key={alert.id} className="space-y-1 py-3.5">
								<p className="break-words">{alert.text}</p>
								<p className="text-soft text-sm">
									{time(alert.created_at)} · {whereAlertWent(alert)}
								</p>
							</li>
						))}
					</ul>
				)}
			</div>
		</Setting>
	);
}

type Alert = Awaited<ReturnType<typeof client.alerts>>[number];

function whereAlertWent({ sent_at, skipped_at, last_error }: Alert) {
	if (sent_at) return `sent at ${time(sent_at)}`;
	if (skipped_at) return "only shown here";
	return last_error ? `not sent yet: ${last_error}` : "not sent yet";
}

const SENDERS = [
	["stripe", "Stripe"],
	["test", "Test address"],
] as const;

type Choice = Parameters<typeof client.chooseSender>[0];

function Senders(props: { apps: App[]; chosen: SetupData["chosen"] }) {
	const { save, saving, problem } = useSave({
		name: "senders",
		save: (choice: Choice) => client.chooseSender(choice),
		queryKey: orpc.setup.queryKey(),
		keep: ({ app, sender, on }) =>
			queryClient.setQueryData(orpc.setup.queryKey(), (setup) => {
				if (!setup) return setup;
				const others = setup.chosen.filter(
					(one) => one.app !== app || one.sender !== sender,
				);
				return { ...setup, chosen: on ? [...others, { app, sender }] : others };
			}),
		couldNot: ({ app, sender }) =>
			`We couldn't save "${Object.fromEntries(SENDERS)[sender]}" for ${props.apps.find((one) => one.id === app)?.name}`,
	});
	const isOn = (app: string, sender: string) =>
		saving.findLast((one) => one.app === app && one.sender === sender)?.on ??
		props.chosen.some((one) => one.app === app && one.sender === sender);
	return (
		<Setting
			title="Which app gets what"
			about={
				<p>
					This counts for events that arrive from now on. What is already
					waiting for an app still goes there.
				</p>
			}
		>
			<div className="panel divide-line divide-y px-5">
				{props.apps.map((app) => (
					<fieldset
						key={app.id}
						className="flex min-w-0 flex-wrap items-center justify-between gap-x-6 py-2"
					>
						<legend className="sr-only">{app.name}</legend>
						<p aria-hidden="true" className="min-w-0 font-medium break-words">
							{app.name}
						</p>
						<div className="flex flex-wrap gap-x-5">
							{SENDERS.filter(
								// Nobody signs test events, so they never reach a real app.
								([sender]) => sender !== "test" || app.test_mode,
							).map(([sender, name]) => (
								<Checkbox
									key={sender}
									checked={isOn(app.id, sender)}
									onChange={(event) =>
										save({
											app: app.id,
											sender,
											on: event.target.checked,
										})
									}
								>
									{name}
								</Checkbox>
							))}
						</div>
					</fieldset>
				))}
			</div>
			<Problem error={problem} />
		</Setting>
	);
}

function PrivateLink() {
	const make = useMutation(orpc.makeLink.mutationOptions());
	const address =
		make.data && `${window.location.origin}/open#${make.data.key}`;
	return (
		<Setting
			title="Open this sandbox on your phone"
			about={
				<p>
					Anyone with the private link can see and change this sandbox. Making a
					new link turns off the old one. Devices that already opened it stay
					in.
				</p>
			}
		>
			{address && <Code>{address}</Code>}
			<div className="flex flex-wrap gap-2">
				<Button disabled={make.isPending} onClick={() => make.mutate({})}>
					{address ? "Make a new link" : "Make a private link"}
				</Button>
				{address && <Copy key={address} text={address} />}
			</div>
			<Problem error={make.error} />
		</Setting>
	);
}

const asError = (message: string | null | undefined) =>
	message ? new Error(message) : null;
