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
import { sandboxes } from "./sandboxes";

/** A person asked us to send events again. */
export const replays = sqliteTable(
	"replays",
	{
		/** Made by whoever asks, so asking twice starts it once. */
		id: text().primaryKey(),
		/** Empty belongs to nobody, so forgetting it can't show it to someone. */
		sandboxId: text("sandbox_id").references(() => sandboxes.id),
		/** What was chosen, to show later. */
		choice: text({ mode: "json" }).notNull(),
		createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
		stoppedAt: integer("stopped_at", { mode: "timestamp_ms" }),
	},
	(table) => [index("replays_by_sandbox").on(table.sandboxId, table.createdAt)],
);

/**
 * One event for one app. Its delivery stays as it was until its turn comes, so
 * stopping a replay leaves nothing to undo. Turns go in the order of insertion.
 */
export const replayEvents = sqliteTable(
	"replay_events",
	{
		replayId: text("replay_id")
			.notNull()
			.references(() => replays.id),
		appId: text("app_id")
			.notNull()
			.references(() => apps.id),
		eventId: text("event_id")
			.notNull()
			.references(() => events.id),
		status: text({ enum: ["queued", "started", "cancelled"] })
			.notNull()
			.default("queued"),
		startedAt: integer("started_at", { mode: "timestamp_ms" }),
	},
	(table) => [
		primaryKey({ columns: [table.replayId, table.appId, table.eventId] }),
		// Without it, deleting one event reads this whole table.
		index("replay_events_by_event").on(table.eventId),
		// Which apps have something queued, for the one-minute check.
		index("replay_events_queued")
			.on(table.appId)
			.where(sql`${table.status} = 'queued'`),
		// Finds what is queued, and what was just started.
		index("replay_events_by_status").on(
			table.appId,
			table.status,
			table.startedAt,
		),
	],
);
