import { parseArgs } from "node:util";

import type { Choice } from "../packages/senders/src/replay";
import {
	listOutages,
	previewReplay,
	replayProgress,
	startReplay,
	stopReplay,
} from "./setup";

const USAGE = `Send events again, until Mint has a dashboard.

  SETUP_KEY=... bun scripts/replay.ts <intake url> <what> --to <app,app>

What to send:
  --events <id,id>             these events
  --outage <id>                everything an outage held up
  --from <time> --until <time> everything that arrived in between
  --include-delivered          also what an app already got

Or:
  --outages                    list the latest outages
  --stop <replay id>           stop the rest of a replay`;

const { values } = parseArgs({
	args: process.argv.slice(3),
	options: {
		to: { type: "string" },
		events: { type: "string" },
		outage: { type: "string" },
		from: { type: "string" },
		until: { type: "string" },
		"include-delivered": { type: "boolean" },
		outages: { type: "boolean" },
		stop: { type: "string" },
	},
});
const list = (text = "") => text.split(",").filter(Boolean);
const time = (at: number | null) => (at ? new Date(at).toLocaleString() : "");

if (values.outages) {
	console.table(
		(await listOutages()).map((outage) => ({
			id: outage.id,
			app: outage.app,
			started: time(outage.started_at),
			"back at": time(outage.recovered_at) || "still down",
			events: outage.events,
			"not delivered": outage.undelivered,
		})),
	);
} else if (values.stop) {
	console.table((await stopReplay(values.stop)).apps);
} else if (values.to) {
	await replay({
		apps: list(values.to),
		events: values.events ? list(values.events) : undefined,
		outage: values.outage,
		from: values.from ? Date.parse(values.from) : undefined,
		to: values.until ? Date.parse(values.until) : undefined,
		includeDelivered: values["include-delivered"],
	});
} else {
	console.log(USAGE);
	process.exit(1);
}

async function replay(choice: Choice) {
	const preview = await previewReplay(choice);
	let delivered = 0;
	for (const app of preview.apps) {
		delivered += app.deliveredBefore;
		const leftOut = [
			[app.leftOutDelivered, "already delivered"],
			[app.leftOutWaiting, "already on their way"],
			[app.leftOutHeld, "held, because we can't confirm the sender"],
		].filter(([count]) => count);
		console.log(
			`${app.name}: ${app.neverDelivered + app.deliveredBefore} events. ${app.neverDelivered} never delivered, ${app.deliveredBefore} delivered before.`,
		);
		for (const [count, why] of leftOut) {
			console.log(`  Left out: ${count} ${why}.`);
		}
	}
	if (preview.total === 0) return console.log("Nothing to send.");
	if (preview.tooMany) {
		console.log(
			`You can send ${preview.most} now. Choose fewer events or apps.`,
		);
		process.exit(1);
	}
	if (delivered > 0) {
		console.log(
			`Careful: ${delivered} were delivered before. An app that doesn't check event IDs will handle them twice, for example as a second order.`,
		);
	}
	const answer = prompt(
		`Send ${preview.total}? Takes about ${preview.seconds} seconds. Type "send":`,
	);
	if (answer !== "send") {
		console.log("Nothing was sent.");
		process.exit(1);
	}
	const id = crypto.randomUUID();
	await startReplay(id, choice, preview.total);
	console.log(`Started. To stop the rest: --stop ${id}`);
	while (true) {
		const { apps } = await replayProgress(id);
		for (const app of apps) {
			console.log(
				`${app.app}: ${app.delivered} of ${app.total} delivered, ${app.trying} failing or being sent, ${app.queued} to go`,
			);
		}
		if (apps.every((app) => app.queued === 0)) break;
		await Bun.sleep(3000);
	}
}
