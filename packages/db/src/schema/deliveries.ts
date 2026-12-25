import { sql } from "drizzle-orm";
import {
	index,
	integer,
	primaryKey,
	sqliteTable,
	text,
} from "drizzle-orm/sqlite-core";

import { apps } from "./apps";
import { events } from "./events";

/** One event going to one app. */
export const deliveries = sqliteTable(
	"deliveries",
	{
		eventId: text("event_id")
			.notNull()
			.references(() => events.id),
		appId: text("app_id")
			.notNull()
			.references(() => apps.id),
		status: text({ enum: ["waiting", "delivered", "needs_you"] })
			.notNull()
			.default("waiting"),
		attempts: integer().notNull().default(0),
		/** The 24 hours of retries count from here. A replay starts them again. */
		createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
		/** The last replay that sent it. */
		replayId: text("replay_id"),
		/** Tries from before that replay, so its waits start short again. */
		attemptsBefore: integer("attempts_before").notNull().default(0),
		dueAt: integer("due_at", { mode: "timestamp_ms" }).notNull(),
		/** While this is in the future, someone is sending it. */
		claimedUntil: integer("claimed_until", { mode: "timestamp_ms" }),
		lastAttemptAt: integer("last_attempt_at", { mode: "timestamp_ms" }),
		lastFailedAt: integer("last_failed_at", { mode: "timestamp_ms" }),
		/** The first time. Later ones are in `attempts`. */
		deliveredAt: integer("delivered_at", { mode: "timestamp_ms" }),
		/** When we stopped retrying it. */
		stoppedAt: integer("stopped_at", { mode: "timestamp_ms" }),
		/** It already jumped the queue once because another event got through. */
		retriedEarly: integer("retried_early", { mode: "boolean" })
			.notNull()
			.default(false),
	},
	(table) => [
		primaryKey({ columns: [table.eventId, table.appId] }),
		index("deliveries_waiting")
			.on(table.appId, table.dueAt)
			.where(sql`${table.status} = 'waiting'`),
		index("deliveries_stopped")
			.on(table.appId, table.stoppedAt)
			.where(sql`${table.status} = 'needs_you'`),
	],
);

/**
 * One try at sending. No finish time means we stopped before the reply. Made
 * WITHOUT ROWID in a migration, which Drizzle can't say: one row less to write.
 */
export const attempts = sqliteTable(
	"attempts",
	{
		eventId: text("event_id").notNull(),
		appId: text("app_id").notNull(),
		number: integer().notNull(),
		startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
		finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
		/** The app's HTTP status, or empty if it never replied. */
		httpStatus: integer("http_status"),
		error: text(),
		/** The start of the app's reply. */
		reply: text(),
		/** Empty if it was not part of a replay. */
		replayId: text("replay_id"),
	},
	(table) => [
		primaryKey({ columns: [table.eventId, table.appId, table.number] }),
	],
);
