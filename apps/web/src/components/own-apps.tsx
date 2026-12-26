import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { count } from "@/lib/format";
import { type client, orpc, queryClient } from "@/lib/orpc";
import type { App } from "@/lib/overview";
import { Button, Code, Copy, Problem, Setting } from "./basics";
import { Form, Input } from "./field";

type SetupData = Awaited<ReturnType<typeof client.setup>>;
type OwnApp = NonNullable<SetupData["newApp"]>;

const refresh = () => queryClient.invalidateQueries();

/** Adds an app of the visitor's own, once it has shown us its code. */
export function OwnApps({ setup, apps }: { setup: SetupData; apps: App[] }) {
	const { ownApps, newApp, mostOwnApps } = setup;
	const [other, setOther] = useState(false);
	const add = useMutation(
		orpc.addApp.mutationOptions({
			onSuccess: () => setOther(false),
			onSettled: refresh,
		}),
	);
	const confirm = useMutation(
		orpc.confirmApp.mutationOptions({
			onSuccess: () => add.reset(),
			onSettled: refresh,
		}),
	);
	const send = (app: { name: string; url: string }) => {
		confirm.reset();
		add.mutate(app);
	};
	return (
		<Setting
			title="Your own apps"
			about={
				<p>
					Add an app that should get your Stripe events. First we send it a
					code, so nobody can point events at an app that isn't theirs.
				</p>
			}
		>
			{ownApps.map((app) => (
				<div key={app.id} className="panel space-y-4 p-5 sm:p-7">
					<h3 className="heading text-xl">{app.name}</h3>
					<p className="font-mono text-sm break-all">{app.url}</p>
					<Secret app={app} />
					<Remove
						app={app}
						waiting={apps.find((one) => one.id === app.id)?.waiting ?? 0}
					/>
				</div>
			))}
			<p aria-live="polite" className="empty:sr-only">
				{confirm.data && !newApp && "Added. It gets every new Stripe event."}
			</p>
			{newApp && !other ? (
				<EnterCode
					app={newApp}
					status={add.data?.status ?? null}
					confirming={confirm.isPending}
					sending={add.isPending}
					onCode={(code) => confirm.mutate({ code })}
					onSendAgain={() => send(newApp)}
					onOther={() => setOther(true)}
				/>
			) : ownApps.length < mostOwnApps ? (
				<AddApp sending={add.isPending} onAdd={send} />
			) : (
				<p className="text-sm">A demo can have {mostOwnApps} of these.</p>
			)}
			<Problem error={add.error ?? confirm.error} />
		</Setting>
	);
}

/** Asks once more, because what still waits for the app is never sent. */
function Remove(props: { app: OwnApp & { id: string }; waiting: number }) {
	const { app, waiting } = props;
	const [asked, setAsked] = useState(false);
	const remove = useMutation(
		orpc.removeApp.mutationOptions({ onSettled: refresh }),
	);
	if (!asked) {
		return <Button onClick={() => setAsked(true)}>Remove {app.name}</Button>;
	}
	return (
		<div className="border-line space-y-4 border-t pt-5">
			<p role="status">
				{app.name} gets no more events.{" "}
				{waiting > 0 &&
					`${count(waiting, "event")} still waiting for it won't be sent. `}
				Its past events and outages stay here. To add it again, you need a new
				code and it gets a new secret.
			</p>
			<div className="flex flex-wrap gap-2">
				<Button
					disabled={remove.isPending}
					onClick={() => remove.mutate({ app: app.id })}
				>
					{remove.isPending ? "Removing…" : `Yes, remove ${app.name}`}
				</Button>
				<Button
					autoFocus
					disabled={remove.isPending}
					onClick={() => setAsked(false)}
				>
					Keep it
				</Button>
			</div>
			<Problem error={remove.error} />
		</div>
	);
}

function AddApp(props: {
	sending: boolean;
	onAdd: (app: { name: string; url: string }) => void;
}) {
	const [name, setName] = useState("");
	const [url, setUrl] = useState("");
	return (
		<Form
			button={props.sending ? "Sending…" : "Send it a code"}
			disabled={props.sending}
			onSubmit={() => props.onAdd({ name: name.trim(), url: url.trim() })}
		>
			<Input
				label="Name"
				hint="How we call it on these pages and in alerts"
				value={name}
				onChange={setName}
				maxLength={40}
				pattern=".*\S.*"
			/>
			<Input
				label="Address"
				hint="It starts with https:// and is open to the internet"
				type="url"
				inputMode="url"
				value={url}
				onChange={setUrl}
				maxLength={500}
				pattern="\s*[hH][tT][tT][pP][sS]://.+"
			/>
		</Form>
	);
}

function EnterCode(props: {
	app: OwnApp;
	/** What the app answered, or null after a reload. */
	status: number | null;
	confirming: boolean;
	sending: boolean;
	onCode: (code: string) => void;
	onSendAgain: () => void;
	onOther: () => void;
}) {
	const { app, status } = props;
	const [code, setCode] = useState("");
	const busy = props.confirming || props.sending;
	return (
		<div className="space-y-5">
			<div aria-live="polite" className="space-y-1.5">
				<p>
					We sent a code to {app.name} at{" "}
					<span className="break-all">{app.url}</span>. It gets no events until
					you enter it here.
				</p>
				{status !== null && (status < 200 || status > 299) && (
					<p>
						It answered with error {status}. If the code isn't in its log, check
						the address.
					</p>
				)}
			</div>
			<p className="text-sm">
				Look in your app's log for a request with{" "}
				<code className="break-all">{'"type":"mint.code"'}</code>. If your app
				checks signatures, give it the secret below first and send a new code.
			</p>
			<Form
				button={props.confirming ? "Checking…" : `Add ${app.name}`}
				disabled={busy}
				onSubmit={() => props.onCode(code.trim())}
			>
				<Input
					label="Code"
					hint="6 digits. It works for 30 minutes."
					inputMode="numeric"
					value={code}
					onChange={setCode}
					pattern="\s*\d{6}\s*"
				/>
			</Form>
			<div className="flex flex-wrap gap-2">
				<Button disabled={busy} onClick={props.onSendAgain}>
					{props.sending ? "Sending…" : "Send a new code"}
				</Button>
				<Button disabled={busy} onClick={props.onOther}>
					Use another address
				</Button>
			</div>
			<Secret app={app} />
		</div>
	);
}

function Secret({ app }: { app: OwnApp }) {
	return (
		<div className="space-y-3">
			<p className="text-sm">
				Mint signs what it sends to {app.name} the way Stripe does, with this
				secret. Use it there instead of the one from Stripe:
			</p>
			<Code>{app.secret}</Code>
			<Copy text={app.secret} />
		</div>
	);
}
