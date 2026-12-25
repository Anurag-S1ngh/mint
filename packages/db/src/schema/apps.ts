import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** An app that receives events, and how it is doing. */
export const apps = sqliteTable("apps", {
	id: text().primaryKey(),
	name: text().notNull(),
	url: text().notNull(),
	/** Signs what we send to this app. Not the sender's secret. */
	secret: text().notNull(),
	addedAt: integer("added_at", { mode: "timestamp_ms" }).notNull(),
	/** The first failure since the last success. Empty means healthy. */
	failingSince: integer("failing_since", { mode: "timestamp_ms" }),
	pausedAt: integer("paused_at", { mode: "timestamp_ms" }),
	nextProbeAt: integer("next_probe_at", { mode: "timestamp_ms" }),
	/** When the next replayed events may go out. */
	replayNextAt: integer("replay_next_at", { mode: "timestamp_ms" })
		.notNull()
		.default(new Date(0)),
	/** Requests allowed at once. Drops to 1 after a recovery, then grows. */
	sendLimit: integer("send_limit").notNull().default(6),
});
