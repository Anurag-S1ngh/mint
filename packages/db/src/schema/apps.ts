import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { sandboxes } from "./sandboxes";

/** An app that receives events, and how it is doing. */
export const apps = sqliteTable(
	"apps",
	{
		id: text().primaryKey(),
		/** Empty belongs to nobody, so forgetting it can't show it to someone. */
		sandboxId: text("sandbox_id").references(() => sandboxes.id),
		name: text().notNull(),
		url: text().notNull(),
		/** Signs what we send to this app. Not the sender's secret. */
		secret: text().notNull(),
		addedAt: integer("added_at", { mode: "timestamp_ms" }).notNull(),
		/** Gets nothing any more. We keep it, because its past events name it. */
		removedAt: integer("removed_at", { mode: "timestamp_ms" }),
		/** The first failure since the last success. Empty means healthy. */
		failingSince: integer("failing_since", { mode: "timestamp_ms" }),
		/** Its last bad answer since then: "500", or why there was none. */
		lastFailure: text("last_failure"),
		pausedAt: integer("paused_at", { mode: "timestamp_ms" }),
		nextProbeAt: integer("next_probe_at", { mode: "timestamp_ms" }),
		/** When the next replayed events may go out. */
		replayNextAt: integer("replay_next_at", { mode: "timestamp_ms" })
			.notNull()
			.default(new Date(0)),
		/** Requests allowed at once. Drops to 1 after a recovery, then grows. */
		sendLimit: integer("send_limit").notNull().default(6),
		/** Only for our test apps: how they answer. They look it up every time. */
		testMode: text("test_mode", { enum: ["ok", "fail", "slow"] }),
		testModeAt: integer("test_mode_at", { mode: "timestamp_ms" }),
	},
	(table) => [
		index("apps_by_sandbox").on(table.sandboxId),
		// The one-minute check must not read every app there is.
		index("apps_failing")
			.on(table.failingSince)
			.where(sql`${table.failingSince} is not null`),
		index("apps_test_mode_changed")
			.on(table.testModeAt)
			.where(sql`${table.testMode} <> 'ok'`),
	],
);
