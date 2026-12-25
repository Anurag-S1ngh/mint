import { sql } from "drizzle-orm";
import {
	index,
	integer,
	primaryKey,
	sqliteTable,
	text,
	uniqueIndex,
} from "drizzle-orm/sqlite-core";

import { apps } from "./apps";
import { events } from "./events";

/** A problem worth telling someone about. */
export const outages = sqliteTable(
	"outages",
	{
		id: text().primaryKey(),
		appId: text("app_id")
			.notNull()
			.references(() => apps.id),
		/** `stuck_events`: some events keep failing while others get through. */
		kind: text({ enum: ["app_down", "stuck_events"] }).notNull(),
		/** The first failure, or when the oldest stuck event arrived. */
		startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
		/** The first success. Emptied again if the app fails before we settle it. */
		recoveredAt: integer("recovered_at", { mode: "timestamp_ms" }),
		/** It happened while the sandbox used the short waits. */
		spedUp: integer("sped_up", { mode: "boolean" }).notNull().default(false),
		/** Finished, and any recovery message is written. It never reopens. */
		settledAt: integer("settled_at", { mode: "timestamp_ms" }),
	},
	(table) => [
		uniqueIndex("outages_one_unsettled")
			.on(table.appId, table.kind)
			.where(sql`${table.settledAt} is null`),
		index("outages_by_app").on(table.appId, table.startedAt),
	],
);

/** The events each outage held up, for its report. Also WITHOUT ROWID. */
export const outageEvents = sqliteTable(
	"outage_events",
	{
		outageId: text("outage_id")
			.notNull()
			.references(() => outages.id),
		eventId: text("event_id")
			.notNull()
			.references(() => events.id),
	},
	(table) => [
		primaryKey({ columns: [table.outageId, table.eventId] }),
		// Without it, deleting one event reads this whole table.
		index("outage_events_by_event").on(table.eventId),
	],
);

/** Messages to the alert channel. Written first, then sent. */
export const alerts = sqliteTable(
	"alerts",
	{
		id: text().primaryKey(),
		outageId: text("outage_id")
			.notNull()
			.references(() => outages.id),
		appId: text("app_id")
			.notNull()
			.references(() => apps.id),
		kind: text({
			enum: [
				"failing",
				"still_failing",
				"stuck_events",
				"retries_stopped",
				"recovered",
			],
		}).notNull(),
		text: text().notNull(),
		createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
		nextTryAt: integer("next_try_at", { mode: "timestamp_ms" }).notNull(),
		attempts: integer().notNull().default(0),
		sentAt: integer("sent_at", { mode: "timestamp_ms" }),
		/** We chose not to send it. `lastError` says why. */
		skippedAt: integer("skipped_at", { mode: "timestamp_ms" }),
		lastError: text("last_error"),
	},
	(table) => [
		// One alert of each kind per outage, however many times we check.
		uniqueIndex("alerts_once").on(table.outageId, table.kind),
		index("alerts_unsent")
			.on(table.appId, table.nextTryAt)
			.where(sql`${table.sentAt} is null and ${table.skippedAt} is null`),
	],
);
