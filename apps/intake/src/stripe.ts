/** Stripe's own libraries reject signatures older than this. */
const MAX_AGE_SECONDS = 5 * 60;

export type HeldReason =
	| "signature_missing"
	| "signature_wrong"
	| "signature_too_old"
	| "event_id_missing";

type StripeEvent = {
	header: string | null;
	body: ArrayBuffer;
	/** The body as text, or null if it is not exact text. */
	text: string | null;
	secret: string;
	/** Arrival time, not "now", so a held event can be checked again later. */
	receivedAt: number;
};

/** Returns why the event must be held, or null if it is genuine. */
export async function checkStripeEvent(event: StripeEvent) {
	const eventId = readEventId(
		event.text ?? new TextDecoder().decode(event.body),
	);
	const heldReason =
		(await checkSignature(event)) ?? (eventId ? null : "event_id_missing");
	return { eventId, heldReason };
}

/** https://docs.stripe.com/webhooks#verify-manually */
async function checkSignature({
	header,
	body,
	secret,
	receivedAt,
}: StripeEvent): Promise<HeldReason | null> {
	const parts = (header ?? "").split(",").map((part) => part.trim());
	const timestamp = parts.find((part) => /^t=\d+$/.test(part))?.slice(2);
	// Stripe sends one v1 per active secret while a secret is being replaced.
	const signatures = parts
		.filter((part) => /^v1=[0-9a-f]{64}$/.test(part))
		.map((part) => Buffer.from(part.slice(3), "hex"));
	if (!timestamp || signatures.length === 0) return "signature_missing";

	// An empty key can't be imported, and nothing can match it anyway.
	if (!secret) return "signature_wrong";
	const key = await crypto.subtle.importKey(
		"raw",
		Buffer.from(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["verify"],
	);
	const signed = Buffer.concat([
		Buffer.from(`${timestamp}.`),
		new Uint8Array(body),
	]);
	const matches = await Promise.all(
		signatures.map((signature) =>
			crypto.subtle.verify("HMAC", key, signature, signed),
		),
	);
	if (!matches.includes(true)) return "signature_wrong";

	const age = receivedAt / 1000 - Number(timestamp);
	return age > MAX_AGE_SECONDS ? "signature_too_old" : null;
}

function readEventId(text: string) {
	try {
		const id = JSON.parse(text)?.id;
		return typeof id === "string" && id ? id : null;
	} catch {
		return null;
	}
}
