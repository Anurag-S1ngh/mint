import {
	index,
	integer,
	sqliteTable,
	text,
	uniqueIndex,
} from "drizzle-orm/sqlite-core";

/** Whoever sends us events, such as Stripe. */
export const senders = sqliteTable("senders", {
	/** Matches `events.source`. */
	source: text().primaryKey(),
	/** Empty until it is changed: then we use the one we were deployed with. */
	secret: text(),
	/** Goes up with every change. Held events checked with an older one are due. */
	secretVersion: integer("secret_version").notNull().default(0),
	// Counted here, so refusing a fake doesn't mean reading a thousand rows.
	heldCount: integer("held_count").notNull().default(0),
	heldBytes: integer("held_bytes").notNull().default(0),
	/** The first event refused because too many are held. */
	refusedAt: integer("refused_at", { mode: "timestamp_ms" }),
	/** Last time the secret changed or held events were cleared. */
	alertFrom: integer("alert_from", { mode: "timestamp_ms" })
		.notNull()
		.default(new Date(0)),
});

/** Like `alerts`, but about a sender and not an app. */
export const senderAlerts = sqliteTable(
	"sender_alerts",
	{
		id: text().primaryKey(),
		source: text()
			.notNull()
			.references(() => senders.source),
		kind: text({ enum: ["held", "held_full"] }).notNull(),
		/** The sender's `alert_from` at the time. */
		since: integer({ mode: "timestamp_ms" }).notNull(),
		text: text().notNull(),
		createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
		nextTryAt: integer("next_try_at", { mode: "timestamp_ms" }).notNull(),
		attempts: integer().notNull().default(0),
		sentAt: integer("sent_at", { mode: "timestamp_ms" }),
		skippedAt: integer("skipped_at", { mode: "timestamp_ms" }),
		lastError: text("last_error"),
	},
	(table) => [
		// One of each kind until the secret changes or held events are cleared.
		uniqueIndex("sender_alerts_once").on(table.source, table.kind, table.since),
		index("sender_alerts_by_source").on(table.source, table.nextTryAt),
	],
);
