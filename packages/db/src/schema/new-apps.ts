import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { sandboxes } from "./sandboxes";

/**
 * An app someone wants to add, until they enter the code we sent there. It isn't
 * in `apps` yet, so nothing that sends events can find it.
 */
export const newApps = sqliteTable("new_apps", {
	/** One at a time. */
	sandboxId: text("sandbox_id")
		.primaryKey()
		.references(() => sandboxes.id),
	/** The ID it gets in `apps`. */
	appId: text("app_id").notNull(),
	name: text().notNull(),
	url: text().notNull(),
	secret: text().notNull(),
	/** Empty if it never reached the app. */
	code: text(),
	sentAt: integer("sent_at", { mode: "timestamp_ms" }).notNull(),
	/** How many codes were entered, right or wrong. */
	guesses: integer().notNull().default(0),
	/** Codes sent on this day, so nobody can flood a stranger's address. */
	day: text().notNull(),
	codes: integer().notNull().default(1),
});
