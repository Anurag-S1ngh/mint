import { checkAddress } from "@mint/senders/address";
import type { Choice } from "@mint/senders/replay";
import { ORPCError, os, type RouterClient } from "@orpc/server";
import { z } from "zod";

import { addDevice, createDemo, findSandbox, replaceLink } from "../access";
import type { Context } from "../context";
import { newSecret } from "../keys";
import { Sandbox } from "../sandbox";

const anyone = os.$context<Context>();

/** Everything but opening a sandbox needs one, and works only inside it. */
const visitor = anyone.use(async ({ context, next }) => {
	const id = await findSandbox(context.db, context.key, "device", Date.now());
	if (!id) {
		throw new ORPCError("UNAUTHORIZED", { message: "Start the demo first." });
	}
	return next({ context: { sandbox: new Sandbox(context, id) } });
});

const id = z.string().min(1).max(100);
const WHOLE_KEY = /^[\w-]{43}$/;
// The delivery Worker says in plain words what is wrong with a choice.
const search = z.object({
	text: z.string().trim().max(200).optional(),
	app: id.optional(),
	status: z.enum(["waiting", "needs_you", "delivered", "held"]).optional(),
	from: z.int().optional(),
	to: z.int().optional(),
});
const choice = z.custom<Choice>((value) => typeof value === "object");

/** Also for something that exists, but in another sandbox. */
function found<T>(value: T | null | false | undefined): T {
	if (!value) throw new ORPCError("NOT_FOUND", { message: "Not found." });
	return value;
}

function worked<T extends object>(value: T | { error: string } | null) {
	const result = found(value);
	if ("error" in result) {
		throw new ORPCError("BAD_REQUEST", { message: result.error });
	}
	return result as T;
}

export const appRouter = {
	/** Starts a demo, unless this browser already has one. */
	start: anyone.handler(async ({ context }) => {
		const { db, key, testAppUrl, network } = context;
		const now = Date.now();
		if (await findSandbox(db, key, "device", now)) return { isNew: false };
		context.setKey(await createDemo(db, testAppUrl, network, now));
		return { isNew: true };
	}),

	/** Opens the sandbox of a private link in this browser. */
	open: anyone
		.input(z.object({ key: z.string(), leaveCurrent: z.boolean() }))
		.handler(async ({ context, input }) => {
			if (!WHOLE_KEY.test(input.key)) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"This link isn't complete. Copy the whole link and open it again.",
				});
			}
			const now = Date.now();
			const linked = await findSandbox(context.db, input.key, "link", now);
			if (!linked) {
				throw new ORPCError("NOT_FOUND", {
					message:
						"This link doesn't work any more. A newer one may have replaced it.",
				});
			}
			const current = await findSandbox(context.db, context.key, "device", now);
			// Opening it twice must not fill the table with keys.
			if (current === linked) return { opened: true };
			// Without an account there is no way back to the one they have now.
			if (current && !input.leaveCurrent) return { opened: false };
			context.setKey(await addDevice(context.db, linked, now));
			return { opened: true };
		}),

	makeLink: visitor.handler(async ({ context }) => ({
		key: await replaceLink(context.db, context.sandbox.id, Date.now()),
	})),

	/** Null without a sandbox: every page asks this first, so it's no error. */
	overview: anyone.handler(async ({ context }) => {
		const now = Date.now();
		const id = await findSandbox(context.db, context.key, "device", now);
		return id ? new Sandbox(context, id).overview(now) : null;
	}),

	setMode: visitor
		.input(z.object({ app: id, mode: z.enum(["ok", "fail", "slow"]) }))
		.handler(async ({ context, input }) => {
			found(await context.sandbox.setMode(input.app, input.mode, Date.now()));
			return { mode: input.mode };
		}),

	/** Tries a failing app right away. */
	tryNow: visitor
		.input(z.object({ app: id }))
		.handler(async ({ context, input }) => ({
			tried: await context.sandbox.tryNow(input.app, Date.now()),
		})),

	/** Up to 10 per call. For 100, call it 10 times. */
	sendSamples: visitor
		.input(z.object({ count: z.int().min(1).max(10) }))
		.handler(async ({ context, input }) =>
			found(await context.sandbox.sendSamples(input.count, Date.now())),
		),

	/** One event that is held until its secret is entered in the setup. */
	sendWrong: visitor.handler(async ({ context }) => {
		const secret = newSecret();
		const { error } = found(
			await context.sandbox.sendSamples(1, Date.now(), secret),
		);
		return { secret, error };
	}),

	setSpeed: visitor
		.input(z.object({ spedUp: z.boolean() }))
		.handler(async ({ context, input }) => {
			if (!(await context.sandbox.setSpeed(input.spedUp, Date.now()))) {
				throw new ORPCError("CONFLICT", {
					message:
						"You can't change the speed while events are waiting or an app is failing. Set your test apps to Succeed and send one event. Then try again.",
				});
			}
			return input;
		}),

	setup: visitor.handler(({ context }) => context.sandbox.setup()),

	chooseSender: visitor
		.input(
			z.object({
				app: id,
				sender: z.enum(["stripe", "test"]),
				on: z.boolean(),
			}),
		)
		.handler(async ({ context, input: { app, sender, on } }) => {
			found(await context.sandbox.chooseSender(app, sender, on));
			return { on };
		}),

	/** Sends a one-time code to an app of their own. No event goes there yet. */
	addApp: visitor
		.input(
			z.object({
				name: z.string().trim().min(1).max(40),
				url: z.string().trim().max(500),
			}),
		)
		.handler(async ({ context, input }) => {
			const { intakeUrl, testAppUrl, webUrl } = context;
			const checked = checkAddress(input.url, [intakeUrl, testAppUrl, webUrl]);
			const { url } = worked(checked);
			const { sandbox } = context;
			return worked(await sandbox.askForCode(input.name, url, Date.now()));
		}),

	/** The code proves that whoever adds the app can see what arrives there. */
	confirmApp: visitor
		.input(
			z.object({
				code: z
					.string()
					.trim()
					.regex(/^\d{6}$/, "The code has 6 digits."),
			}),
		)
		.handler(async ({ context, input }) =>
			worked(await context.sandbox.enterCode(input.code, Date.now())),
		),

	/** Its past events, tries and outages stay. */
	removeApp: visitor
		.input(z.object({ app: id }))
		.handler(async ({ context, input }) => ({
			removed: found(await context.sandbox.removeApp(input.app, Date.now())),
		})),

	events: visitor
		.input(
			search.extend({
				after: z.object({ received_at: z.int(), id }).optional(),
			}),
		)
		.handler(({ context, input: { after, ...search } }) =>
			context.sandbox.events(search, after),
		),

	/** To send all matches again, not only those on the page. */
	eventIds: visitor
		.input(search)
		.handler(({ context, input }) => context.sandbox.eventIds(input)),

	event: visitor
		.input(z.object({ id }))
		.handler(async ({ context, input }) =>
			found(await context.sandbox.event(input.id)),
		),

	outages: visitor.handler(({ context }) => context.sandbox.outages()),

	/** An outage with each event it held up. */
	outage: visitor
		.input(z.object({ id }))
		.handler(async ({ context, input }) =>
			found(await context.sandbox.report(input.id)),
		),

	alerts: visitor.handler(({ context }) => context.sandbox.alerts()),

	/** Null turns it off. Otherwise a first message has to get through. */
	setAlertChannel: visitor
		.input(
			z.object({
				url: z
					.string()
					.max(500)
					.regex(
						/^https:\/\/(hooks\.slack\.com\/services|discord(app)?\.com\/api\/webhooks)\/\S+$/,
						"Paste a Slack or Discord webhook address.",
					)
					.nullable(),
			}),
		)
		.handler(async ({ context, input }) => {
			if (input.url !== null) {
				const { error } = await context.delivery.tryChannel(input.url);
				if (error) {
					throw new ORPCError("BAD_REQUEST", {
						message: `The test message didn't arrive: ${error}. Not saved.`,
					});
				}
			}
			await context.sandbox.setAlertChannel(input.url);
			return { on: input.url !== null };
		}),

	setSecret: visitor
		.input(
			z.object({
				// Also catches a Stripe API key pasted by mistake.
				secret: z
					.string()
					.trim()
					.max(200)
					.regex(
						/^whsec_\S+$/,
						'A Stripe signing secret starts with "whsec_".',
					),
			}),
		)
		.handler(async ({ context, input }) => {
			await context.delivery.setSecret(context.sandbox.id, input.secret);
			return { changed: true };
		}),

	held: visitor.handler(({ context }) =>
		context.delivery.listHeld(context.sandbox.id),
	),

	clearHeld: visitor
		.input(z.object({ ids: z.array(id).min(1).max(1000) }))
		.handler(async ({ context, input }) => ({
			deleted: await context.delivery.clearHeld(context.sandbox.id, input.ids),
		})),

	previewReplay: visitor
		.input(z.object({ choice }))
		.handler(async ({ context, input }) =>
			worked(
				await context.delivery.previewReplay(context.sandbox.id, input.choice),
			),
		),

	/** `id` is made by the page, so a double click starts one replay. */
	startReplay: visitor
		.input(z.object({ id: z.uuid(), choice, expected: z.int().min(1) }))
		.handler(async ({ context, input }) =>
			worked(
				await context.delivery.startReplay(
					context.sandbox.id,
					input.id,
					input.choice,
					input.expected,
				),
			),
		),

	replay: visitor
		.input(z.object({ id }))
		.handler(async ({ context, input }) =>
			found(
				await context.delivery.replayProgress(context.sandbox.id, input.id),
			),
		),

	stopReplay: visitor
		.input(z.object({ id }))
		.handler(async ({ context, input }) =>
			found(await context.delivery.stopReplay(context.sandbox.id, input.id)),
		),
};
export type AppRouter = typeof appRouter;
export type AppRouterClient = RouterClient<typeof appRouter>;
