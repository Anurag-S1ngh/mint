import type { Fetcher } from "./send";

const REPLY_WITHIN = 10_000;

/** Where alerts go. Its address is a secret: whoever has it can post there. */
export type Channel = { kind: "slack" | "discord"; url: string };

/** Null if this isn't a Slack or Discord webhook address. */
export function parseChannel(address: string | undefined): Channel | null {
	if (!address || !URL.canParse(address)) return null;
	const { protocol, hostname, pathname } = new URL(address);
	// Our own computer, to test without posting to a real channel.
	if (protocol === "http:" && hostname === "localhost") {
		return { kind: "discord", url: address };
	}
	if (protocol !== "https:") return null;
	if (hostname === "hooks.slack.com" && pathname.startsWith("/services/")) {
		return { kind: "slack", url: address };
	}
	if (
		(hostname === "discord.com" || hostname === "discordapp.com") &&
		pathname.startsWith("/api/webhooks/")
	) {
		return { kind: "discord", url: address };
	}
	return null;
}

/**
 * Where one app's or sender's alerts go. A demo's go to its visitor's own
 * channel or nowhere, never to the owner's.
 */
export async function findChannel(
	db: D1Database,
	about: { app: string } | { source: string },
	ownersAddress: string,
): Promise<Channel | null> {
	const [table, column, id] =
		"app" in about
			? ["apps", "id", about.app]
			: ["senders", "source", about.source];
	const row = await db
		.prepare(
			`SELECT kind, alert_url FROM sandboxes
			WHERE id = (SELECT sandbox_id FROM ${table} WHERE ${column} = ?)`,
		)
		.bind(id)
		.first<{ kind: "owner" | "demo"; alert_url: string | null }>();
	if (row?.kind === "owner") return parseChannel(ownersAddress);
	return parseChannel(row?.alert_url ?? undefined);
}

export type Posted = { ok: true } | { ok: false; error: string; wait: number };

/** Posts one message. `wait` is how long the channel asked us to hold off. */
export async function post(
	channel: Channel,
	text: string,
	fetcher: Fetcher,
): Promise<Posted> {
	try {
		const response = await fetcher(address(channel), {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(message(channel, text)),
			redirect: "manual",
			signal: AbortSignal.timeout(REPLY_WITHIN),
		});
		await response.body?.cancel();
		if (response.ok) return { ok: true };
		const seconds = Number(response.headers.get("retry-after"));
		return {
			ok: false,
			error: `${channel.kind} replied ${response.status}`,
			wait: seconds > 0 ? seconds * 1000 : 0,
		};
	} catch {
		// The error text could repeat the address, which is a secret.
		return { ok: false, error: `Could not reach ${channel.kind}`, wait: 0 };
	}
}

/** Says hello, so a wrong address shows up now and not during an outage. */
export async function tryChannel(
	url: string,
	fetcher: Fetcher = (url, init) => fetch(url, init),
) {
	const channel = parseChannel(url);
	if (!channel) return { error: "This isn't a Slack or Discord webhook" };
	const text = "Mint can reach you here. This is where alerts will arrive.";
	const posted = await post(channel, text, fetcher);
	return posted.ok ? { error: null } : { error: posted.error };
}

function address({ kind, url }: Channel) {
	if (kind === "slack") return url;
	// Without this Discord says yes even when it didn't save the message.
	const withWait = new URL(url);
	withWait.searchParams.set("wait", "true");
	return withWait.href;
}

/** App names are typed by people, so they must not be able to ping everyone. */
function message({ kind }: Channel, text: string) {
	if (kind === "discord") {
		return { content: text.slice(0, 2000), allowed_mentions: { parse: [] } };
	}
	return {
		text: text
			.replaceAll("&", "&amp;")
			.replaceAll("<", "&lt;")
			.replaceAll(">", "&gt;"),
	};
}
