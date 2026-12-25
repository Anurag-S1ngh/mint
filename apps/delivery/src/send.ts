const REPLY_CHARACTERS = 500;

export type Outcome = {
	delivered: boolean;
	httpStatus: number | null;
	error: string | null;
	reply: string | null;
};

export type Outgoing = {
	id: string;
	attempt: number;
	url: string;
	secret: string;
	contentType: string;
	body: Uint8Array<ArrayBuffer>;
	/** How many milliseconds the app has to answer. */
	replyWithin: number;
};

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/** Sends one event. Every way an app can fail comes back as an outcome. */
export async function send(
	event: Outgoing,
	fetcher: Fetcher,
	now: number,
): Promise<Outcome> {
	const signature = await sign(event.body, event.secret, now);
	let response: Response;
	try {
		response = await fetcher(event.url, {
			method: "POST",
			headers: {
				"content-type": event.contentType,
				"stripe-signature": signature,
				"x-mint-event-id": event.id,
				"x-mint-attempt": String(event.attempt),
			},
			body: event.body,
			// A redirect could lead anywhere, so it counts as a failure.
			redirect: "manual",
			signal: AbortSignal.timeout(event.replyWithin),
		});
	} catch (error) {
		const timedOut = error instanceof Error && error.name === "TimeoutError";
		return {
			delivered: false,
			httpStatus: null,
			error: timedOut
				? `No reply within ${event.replyWithin / 1000} seconds`
				: `Could not connect: ${error instanceof Error ? error.message : error}`,
			reply: null,
		};
	}
	return {
		delivered: response.ok,
		httpStatus: response.status,
		error: null,
		reply: await readStart(response),
	};
}

/** Signed fresh each time, because Stripe's libraries reject old signatures. */
async function sign(
	body: Uint8Array<ArrayBuffer>,
	secret: string,
	now: number,
) {
	const timestamp = Math.floor(now / 1000);
	const key = await crypto.subtle.importKey(
		"raw",
		Buffer.from(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["sign"],
	);
	const signed = Buffer.concat([Buffer.from(`${timestamp}.`), body]);
	const signature = await crypto.subtle.sign("HMAC", key, signed);
	return `t=${timestamp},v1=${Buffer.from(signature).toString("hex")}`;
}

/** Reads only what we show, so a huge reply can't use up our memory. */
async function readStart(response: Response) {
	const reader = response.body?.getReader();
	if (!reader) return "";
	const decoder = new TextDecoder();
	let text = "";
	try {
		while (text.length < REPLY_CHARACTERS) {
			const { done, value } = await reader.read();
			if (done) break;
			text += decoder.decode(value, { stream: true });
		}
		await reader.cancel();
	} catch {
		// The status already arrived, and that is what decides the outcome.
	}
	return text.slice(0, REPLY_CHARACTERS);
}
