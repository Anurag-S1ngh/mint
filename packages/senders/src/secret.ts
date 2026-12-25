export type SigningSecret = {
	secret: string;
	/** Goes up with every change, so we know which one an event was checked with. */
	version: number;
};

/** The one sender that starts with the secret Mint was deployed with. */
const OWNERS_SENDER = "stripe";

/** The sender's current secret. An empty one never matches anything. */
export async function loadSecret(
	db: D1Database,
	source: string,
	deployed: string,
): Promise<SigningSecret> {
	const row = await db
		.prepare("SELECT secret, secret_version FROM senders WHERE source = ?")
		.bind(source)
		.first<{ secret: string | null; secret_version: number }>();
	return {
		// Never the owner's secret for someone else's sender.
		secret: row?.secret ?? (source === OWNERS_SENDER ? deployed : ""),
		version: row?.secret_version ?? 0,
	};
}
