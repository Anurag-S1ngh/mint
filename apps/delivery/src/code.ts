import { type Fetcher, send } from "./send";

const REPLY_WITHIN = 10_000;

export type NewApp = { id: string; url: string; secret: string; code: string };

/**
 * Sends an app its one-time code, signed like an event. What the app answers
 * stays here: until the code is entered, it may be a stranger's.
 */
export async function sendCode(
	{ id, url, secret, code }: NewApp,
	fetcher: Fetcher = (url, init) => fetch(url, init),
) {
	const message = {
		// Some apps ignore an event without one.
		id,
		type: "mint.code",
		code,
		message: "Enter this code in Mint to get your events here.",
	};
	const { httpStatus, error } = await send(
		{
			id,
			attempt: 1,
			url,
			secret,
			contentType: "application/json",
			body: new TextEncoder().encode(JSON.stringify(message)),
			replyWithin: REPLY_WITHIN,
		},
		fetcher,
		Date.now(),
	);
	return { status: httpStatus, error };
}
