import type { Database } from "bun:sqlite";
import { asD1, migratedDatabase } from "@mint/db/test/fake-d1";

import { Alerts, appAlerts, senderAlerts } from "../src/alerts";
import { runBatch, runHeldBatch } from "../src/batch";
import { type Channel, parseChannel } from "../src/channel";
import { HeldEvents, sendersToCheck } from "../src/held";
import { Outages } from "../src/outages";
import { type Alarm, Runner } from "../src/runner";
import type { Fetcher } from "../src/send";
import { Sender } from "../src/sender";
import { Store } from "../src/store";
import { sweep } from "../src/sweep";

/** Only stops a test that hangs. No test may depend on how fast it runs. */
export const HANG_LIMIT = 60_000;

export const START = Date.UTC(2026, 11, 25, 9);
export const MINUTE = 60_000;

export type Request = {
	app: string;
	event: string;
	at: number;
	headers: Headers;
	body: Uint8Array;
};
type Answer = (request: Request) => Response | Promise<Response>;

/** For tests only: a database, a clock we control and some receiving apps. */
export class World {
	now = START;
	requests: Request[] = [];
	mostAtOnce = 0;
	/** Set to stop the process at that step: 1 is the first. */
	crashAt = Number.POSITIVE_INFINITY;
	steps = 0;
	crashed = false;
	private atOnce = 0;
	private answers = new Map<string, Answer>();
	readonly sqlite: Database = migratedDatabase();

	addApp(id: string, answer: Answer, sources = ["stripe"]) {
		this.answers.set(id, answer);
		this.sqlite.run(
			"INSERT INTO apps (id, name, url, secret, added_at, sandbox_id) VALUES (?, ?, ?, ?, ?, 'owner')",
			[id, id, `https://${id}.test/hook`, `whsec_${id}`, START],
		);
		for (const source of sources) this.choose(id, source);
	}

	choose(appId: string, source: string, chosenAt = START) {
		this.sqlite.run(
			"INSERT INTO app_sources (source, app_id, chosen_at) VALUES (?, ?, ?)",
			[source, appId, chosenAt],
		);
	}

	setAnswer(id: string, answer: Answer) {
		this.answers.set(id, answer);
	}

	/** A verified event. The sweep gives it its deliveries. */
	addEvent(
		id: string,
		receivedAt = this.now,
		body: string | Uint8Array = id,
		source = "stripe",
	) {
		this.sqlite.run(
			`INSERT INTO events (id, source, event_id, received_at, verified_at, headers, body)
			VALUES (?, ?, ?, ?, ?, '{"content-type":"application/json"}', ?)`,
			[id, source, `evt_${id}`, receivedAt, receivedAt, body],
		);
	}

	addEvents(count: number) {
		for (let i = 0; i < count; i++) this.addEvent(`e${i}`);
	}

	sweep() {
		return sweep(asD1(this.sqlite), this.now);
	}

	/** Each app's alarm. Like the database, it survives a crash. */
	readonly alarms = new Map<string, number>();

	private step() {
		if (this.crashed || ++this.steps === this.crashAt) {
			this.crashed = true;
			throw new Error("Crashed");
		}
	}

	/** What reached the alert channel, and how the channel answers. */
	posts: { at: number; text: string }[] = [];
	channelAnswer: () => Response = () => new Response(null, { status: 204 });
	channel: Channel | null = parseChannel(
		"https://discord.com/api/webhooks/1/x",
	);
	private background: Promise<void>[] = [];

	private alerts(queue: ReturnType<typeof appAlerts>) {
		const fetcher: Fetcher = async (_, init) => {
			this.step();
			const response = this.channelAnswer();
			if (response.ok) {
				const { content } = JSON.parse(init.body as string);
				this.posts.push({ at: (this.now - START) / MINUTE, text: content });
			}
			this.step();
			return response;
		};
		return new Alerts(
			this.db(),
			queue,
			async () => this.channel,
			fetcher,
			() => this.now,
		);
	}

	/** A step on each side: a crash before the save, and just after it. */
	private db() {
		const step = () => this.step();
		return asD1(this.sqlite, { beforeCall: step, afterCall: step });
	}

	/** Lives minute by minute: alarms fire on time and the sweep runs. */
	async live(minutes: number, appIds = ["orders"]) {
		const end = this.now + minutes * MINUTE;
		while (this.now < end) {
			const nextSweep = (Math.floor(this.now / MINUTE) + 1) * MINUTE;
			const alarms = appIds.filter(
				(id) => (this.alarms.get(id) ?? Number.POSITIVE_INFINITY) < nextSweep,
			);
			const first = alarms.sort(
				(a, b) => (this.alarms.get(a) ?? 0) - (this.alarms.get(b) ?? 0),
			)[0];
			if (first) {
				await this.fireAlarm(first);
				continue;
			}
			this.now = nextSweep;
			for (const appId of await this.sweep()) await this.start(appId);
			for (const source of await sendersToCheck(asD1(this.sqlite))) {
				await this.checkHeld(source);
			}
		}
	}

	/** The secret we were deployed with. */
	deployedSecret = "whsec_deployed";

	held(source = "stripe") {
		return new HeldEvents(this.db(), source, this.deployedSecret);
	}

	/** Starts the sender's recheck and waits for everything it does. */
	async checkHeld(source = "stripe") {
		const runner = new Runner(
			() =>
				runHeldBatch({
					held: this.held(source),
					alerts: this.alerts(senderAlerts(source)),
					wakeApps: async (appIds) => {
						for (const appId of appIds) await this.start(appId);
					},
					inBackground: (work) => this.background.push(work),
					clock: () => this.now,
				}),
			this.alarm(source),
			() => this.now,
		);
		await runner.start().finally(() => this.finishBackground());
	}

	private finishBackground() {
		return Promise.all(this.background.splice(0));
	}

	private alarm(key: string): Alarm {
		const stored = async <T>(work: () => T) => {
			this.step();
			const result = work();
			this.step();
			return result;
		};
		return {
			getAlarm: () => stored(() => this.alarms.get(key) ?? null),
			setAlarm: (time) =>
				stored(() => {
					this.alarms.set(key, time);
				}),
			deleteAlarm: () =>
				stored(() => {
					this.alarms.delete(key);
				}),
		};
	}

	/** Wakes the app's sender and waits for everything it does. */
	async start(appId: string) {
		await this.runner(appId).start();
	}

	/** A sender with its runner, as they are right after a (re)start. */
	runner(appId: string) {
		const sender = this.sender(appId);
		const alarm = this.alarm(appId);
		const batches = { sizes: [] as number[], open: 0, mostOpen: 0 };
		const runner = new Runner(
			async () => {
				batches.mostOpen = Math.max(batches.mostOpen, ++batches.open);
				const before = this.requests.length;
				try {
					return await runBatch({
						sender,
						outages: new Outages(this.db(), appId),
						alerts: this.alerts(appAlerts(appId)),
						inBackground: (work) => this.background.push(work),
						clock: () => this.now,
					});
				} finally {
					batches.open--;
					batches.sizes.push(this.requests.length - before);
				}
			},
			alarm,
			() => this.now,
		);
		return {
			batches,
			alarm,
			start: () => {
				sender.nudge();
				return runner.start().finally(() => this.finishBackground());
			},
		};
	}

	/** Moves to the alarm and fires it. Cloudflare clears it as it fires. */
	async fireAlarm(appId: string, runner = this.runner(appId)) {
		const time = this.alarms.get(appId);
		if (time === undefined) throw new Error("No alarm is set");
		this.now = Math.max(this.now, time);
		this.alarms.delete(appId);
		await runner.start();
	}

	sender(appId: string) {
		const step = () => this.step();
		const db = this.db();
		const fetcher: Fetcher = async (url, init) => {
			step();
			const response = await this.receive(url, init);
			step();
			return response;
		};
		return new Sender(
			new Store(db, appId),
			new Outages(db, appId),
			fetcher,
			() => this.now,
			async (ms) => {
				this.now += ms;
			},
		);
	}

	/** Runs one app's sender whenever it asks to, until `until`. */
	async runUntil(appId: string, until: number) {
		const sender = this.sender(appId);
		while (this.now <= until) {
			const next = await sender.run();
			if (next === null || next > until) break;
			this.now = Math.max(this.now, next);
		}
		this.now = until;
	}

	/** After a crash nothing is remembered: only the one-minute sweep is left. */
	async restartAndRunFor(minutes: number) {
		this.crashAt = Number.POSITIVE_INFINITY;
		this.crashed = false;
		for (let i = 0; i < minutes; i++) {
			this.now += MINUTE;
			for (const appId of await this.sweep()) await this.runner(appId).start();
		}
	}

	private async receive(url: string, init: RequestInit) {
		const app = new URL(url).hostname.replace(".test", "");
		const headers = new Headers(init.headers);
		const request = {
			app,
			event: headers.get("x-mint-event-id") ?? "",
			at: this.now,
			headers,
			body: init.body as Uint8Array,
		};
		this.requests.push(request);
		this.mostAtOnce = Math.max(this.mostAtOnce, ++this.atOnce);
		try {
			// Lets requests that start together overlap.
			await Promise.resolve();
			const answer = this.answers.get(app);
			if (!answer) throw new Error("Connection refused");
			return await answer(request);
		} finally {
			this.atOnce--;
		}
	}

	received(app: string) {
		return new Set(
			this.requests.filter((r) => r.app === app).map((r) => r.event),
		);
	}

	secondsOf(event: string) {
		return this.requests
			.filter((r) => r.event === event)
			.map((r) => (r.at - START) / 1000);
	}

	count(app: string, status: string) {
		const row = this.sqlite
			.query(
				"SELECT count(*) AS n FROM deliveries WHERE app_id = ? AND status = ?",
			)
			.get(app, status) as { n: number };
		return row.n;
	}

	/** Events being sent right now. */
	claimed(app: string) {
		const row = this.sqlite
			.query(
				"SELECT count(*) AS n FROM deliveries WHERE app_id = ? AND status = 'waiting' AND claimed_until > ?",
			)
			.get(app, this.now) as { n: number };
		return row.n;
	}

	app(id: string) {
		return this.sqlite.query("SELECT * FROM apps WHERE id = ?").get(id) as {
			failing_since: number | null;
			paused_at: number | null;
			next_probe_at: number | null;
			send_limit: number;
		};
	}

	attempts(event: string) {
		return this.sqlite
			.query("SELECT * FROM attempts WHERE event_id = ? ORDER BY number")
			.all(event) as {
			number: number;
			http_status: number | null;
			error: string | null;
			reply: string | null;
			finished_at: number | null;
			replay_id: string | null;
		}[];
	}
}

/** Waits for something to happen, however long this computer takes. */
export async function until(happened: () => boolean) {
	while (!happened()) await Bun.sleep(1);
}

export const ok: Answer = () => new Response("thanks");
export const broken: Answer = () => new Response("oops", { status: 500 });
