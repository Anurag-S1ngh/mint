import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";

import { Button, Copy, Page, Problem, Section } from "@/components/basics";
import { count, duration, size, time, useNow } from "@/lib/format";
import { type client, orpc, queryClient } from "@/lib/orpc";
import { type App, type Overview, useOverview } from "@/lib/overview";
import { HELD_REASONS } from "@/lib/status";

export const Route = createFileRoute("/setup")({ component: Setup });

type SetupData = Awaited<ReturnType<typeof client.setup>>;

const refresh = () => queryClient.invalidateQueries();

function Setup() {
	const { data: overview, interval } = useOverview();
	const { data: setup, error } = useQuery(
		orpc.setup.queryOptions({ refetchInterval: interval }),
	);
	const now = useNow();
	if (!overview) return null;
	return (
		<Page name="Setup" title={setup ? arriving(setup, now) : "Setup"}>
			<Problem error={error} />
			<StripeAddress stripe={overview.stripe} />
			<Secret stripe={overview.stripe} />
			<Held />
			{setup && <Alerts channel={setup.channel} />}
			{setup && <Senders apps={overview.apps} chosen={setup.chosen} />}
			<PrivateLink />
		</Page>
	);
}

function arriving({ last }: SetupData, now: number) {
	if (!last) return "Nothing has arrived from Stripe yet.";
	const ago = duration(now - last.received_at);
	return last.held
		? `The last Stripe event arrived ${ago} ago, but we couldn't confirm it. Check the signing secret.`
		: `Stripe events are arriving. The last one came ${ago} ago.`;
}

function StripeAddress({ stripe }: { stripe: Overview["stripe"] }) {
	if (!stripe.address) return null;
	return (
		<Section title="Your Stripe address">
			<p className="text-sm">
				In Stripe, add this as a webhook endpoint. The orders you send from the
				test bench arrive here too.
			</p>
			<p className="font-mono text-sm break-all">{stripe.address}</p>
			<Copy text={stripe.address} />
		</Section>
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
		<Section title="Signing secret">
			<p className="text-sm">
				It proves that an event really comes from Stripe. Stripe shows it next
				to the endpoint.
			</p>
			{stripe.secret ? (
				<p className="font-mono text-sm break-all">
					For now we made one up: {stripe.secret}
				</p>
			) : (
				<p className="text-sm">Yours is saved. We don't show it again.</p>
			)}
			<Field
				label="New signing secret"
				value={secret}
				onChange={setSecret}
				pattern="\s*whsec_\S+\s*"
				hint="It starts with whsec_"
				button={save.isPending ? "Saving…" : "Save the secret"}
				disabled={save.isPending}
				onSubmit={() => save.mutate({ secret: secret.trim() })}
			/>
			<p aria-live="polite">
				{save.data &&
					"Saved. We check held events again now and deliver the good ones."}
			</p>
			<Problem error={save.error} />
		</Section>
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
		<Section title="Held events">
			<p className="text-sm">
				When a signature doesn't match, we keep the event but don't send it on.
				Once the secret is right, the good ones go out by themselves, once.
			</p>
			<Problem error={held.error} />
			{held.data && events.length === 0 && <p>None are held.</p>}
			{events.length > 0 && (
				<>
					<p>
						{count(events.length, "event is", "events are")} held. If Stripe
						sent {events.length === 1 ? "it" : "them"}, save the right secret
						above.
					</p>
					<ul className="divide-y divide-neutral-200">
						{events.slice(0, 10).map((event) => (
							<li key={event.id} className="py-2">
								<Link
									to="/events/$id"
									params={{ id: event.id }}
									className="break-all underline"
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
							className="flex min-h-11 items-center underline"
						>
							See all {events.length.toLocaleString()}
						</Link>
					)}
					<DeleteHeld ids={events.slice(0, 1000).map((event) => event.id)} />
				</>
			)}
			<div className="space-y-2">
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
					<div aria-live="polite" className="space-y-2">
						<p>It is held. Save this secret above and it gets delivered:</p>
						<p className="font-mono text-sm break-all select-all">
							{sendWrong.data.secret}
						</p>
						<Copy text={sendWrong.data.secret} />
					</div>
				)}
				<Problem error={sendWrong.error ?? asError(sendWrong.data?.error)} />
			</div>
		</Section>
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
		<div className="space-y-2">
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
		<Section title="Alerts">
			<p>
				{channel
					? `Alerts go to your ${channel}.`
					: "No Slack or Discord is connected, so alerts only show here."}
			</p>
			<p className="text-sm">
				You get one when an app has been failing for {duration(alertAfter)}, a
				reminder after {duration(remindAfter)}, and one when it works again.
			</p>
			<Field
				label={channel ? "Another webhook address" : "Webhook address"}
				value={url}
				onChange={setUrl}
				type="url"
				pattern="\s*https://(hooks\.slack\.com/services|discord(app)?\.com/api/webhooks)/\S+\s*"
				hint="From Slack or Discord. We post a test message there before saving it."
				button={save.isPending ? "Trying it…" : "Send a test and save"}
				disabled={save.isPending}
				onSubmit={() => save.mutate({ url: url.trim() })}
			/>
			{channel && (
				<Button
					disabled={save.isPending}
					onClick={() => save.mutate({ url: null })}
				>
					Turn off {channel}
				</Button>
			)}
			<p aria-live="polite">
				{save.data &&
					(save.data.on ? "Saved. The test message is there." : "Turned off.")}
			</p>
			<Problem error={save.error} />
			<h3 className="font-medium">Latest alerts</h3>
			<Problem error={alerts.error} />
			{alerts.data?.length === 0 && <p className="text-sm">None yet.</p>}
			<ul className="divide-y divide-neutral-200">
				{alerts.data?.slice(0, 10).map((alert) => (
					<li key={alert.id} className="py-2">
						<p className="break-words">{alert.text}</p>
						<p className="text-sm text-neutral-600">
							{time(alert.created_at)} · {whereAlertWent(alert)}
						</p>
					</li>
				))}
			</ul>
		</Section>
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

function Senders(props: { apps: App[]; chosen: SetupData["chosen"] }) {
	const choose = useMutation(
		orpc.chooseSender.mutationOptions({ onSettled: refresh }),
	);
	const isOn = (app: string, sender: string) => {
		const { variables, isPending } = choose;
		if (isPending && variables.app === app && variables.sender === sender) {
			return variables.on;
		}
		return props.chosen.some((one) => one.app === app && one.sender === sender);
	};
	return (
		<Section title="Which app gets what">
			{props.apps.map((app) => (
				<fieldset
					key={app.id}
					className="rounded border border-neutral-300 p-3"
				>
					<legend className="px-1 font-medium">{app.name}</legend>
					<div className="flex flex-wrap gap-x-5">
						{SENDERS.filter(
							// Nobody signs test events, so they never reach a real app.
							([sender]) => sender !== "test" || app.test_mode,
						).map(([sender, name]) => (
							<label key={sender} className="flex min-h-11 items-center gap-2">
								<input
									type="checkbox"
									checked={isOn(app.id, sender)}
									disabled={choose.isPending}
									onChange={(event) =>
										choose.mutate({
											app: app.id,
											sender,
											on: event.target.checked,
										})
									}
								/>
								{name}
							</label>
						))}
					</div>
				</fieldset>
			))}
			<p className="text-sm">
				This counts for events that arrive from now on. What is already waiting
				for an app still goes there.
			</p>
			<Problem error={choose.error} />
		</Section>
	);
}

function PrivateLink() {
	const make = useMutation(orpc.makeLink.mutationOptions());
	const address =
		make.data && `${window.location.origin}/open#${make.data.key}`;
	return (
		<Section title="Open this sandbox on your phone">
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
				{address && <Copy key={address} text={address} />}
			</div>
			<Problem error={make.error} />
		</Section>
	);
}

/** One line to fill in, with its button. The browser checks the pattern. */
function Field(props: {
	label: string;
	hint: string;
	value: string;
	onChange: (value: string) => void;
	type?: "url";
	pattern: string;
	button: string;
	disabled: boolean;
	onSubmit: () => void;
}) {
	const submit = (event: FormEvent) => {
		event.preventDefault();
		props.onSubmit();
	};
	return (
		<form onSubmit={submit} className="space-y-2">
			<label className="block">
				<span className="font-medium">{props.label}</span>
				<span className="block text-sm">{props.hint}</span>
				<input
					required
					type={props.type ?? "text"}
					value={props.value}
					onChange={(event) => props.onChange(event.target.value)}
					pattern={props.pattern}
					title={props.hint}
					autoComplete="off"
					autoCapitalize="off"
					spellCheck={false}
					className="mt-1 min-h-11 w-full rounded border border-neutral-400 px-3 font-mono text-base"
				/>
			</label>
			<Button type="submit" disabled={props.disabled}>
				{props.button}
			</Button>
		</form>
	);
}

const asError = (message: string | null | undefined) =>
	message ? new Error(message) : null;
