export type SigningSecret = {
	secret: string;
	/** Goes up with every change, so we know which one an event was checked with. */
	version: number;
};

/** The sender's current secret, or the one we were deployed with if none is set. */
export async function loadSecret(
	db: D1Database,
	source: string,
	deployed: string,
): Promise<SigningSecret> {
	const row = await db
		.prepare("SELECT secret, secret_version FROM senders WHERE source = ?")
		.bind(source)
		.first<{ secret: string | null; secret_version: number }>();
	return { secret: row?.secret ?? deployed, version: row?.secret_version ?? 0 };
}
