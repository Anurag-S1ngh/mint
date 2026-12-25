/** 256 random bits: nobody can guess one. */
export function newKey() {
	const bytes = crypto.getRandomValues(new Uint8Array(32));
	return Buffer.from(bytes).toString("base64url");
}

/** What we store instead of the key itself. */
export async function hash(text: string) {
	const digest = await crypto.subtle.digest("SHA-256", Buffer.from(text));
	return Buffer.from(digest).toString("hex");
}

/** Looks like one from Stripe. */
export function newSecret() {
	return `whsec_${newKey()}`;
}
