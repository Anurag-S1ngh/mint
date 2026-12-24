import {
	integer,
	primaryKey,
	sqliteTable,
	text,
} from "drizzle-orm/sqlite-core";

import { apps } from "./apps";

/** The senders each app chose. An app with none gets no events. */
export const appSources = sqliteTable(
	"app_sources",
	{
		/** Matches `events.source`, such as "stripe". */
		source: text().notNull(),
		appId: text("app_id")
			.notNull()
			.references(() => apps.id),
		/**
		 * Set by the database clock. The app gets this sender's events that arrive
		 * from then on, so choosing one later never brings in old events.
		 */
		chosenAt: integer("chosen_at", { mode: "timestamp_ms" }).notNull(),
	},
	(table) => [primaryKey({ columns: [table.source, table.appId] })],
);
