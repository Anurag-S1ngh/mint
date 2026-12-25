import {
	index,
	integer,
	primaryKey,
	sqliteTable,
	text,
} from "drizzle-orm/sqlite-core";

/** One visitor's private Mint. Everything else belongs to one, directly or not. */
export const sandboxes = sqliteTable(
	"sandboxes",
	{
		id: text().primaryKey(),
		/** Only a demo has daily limits and is deleted when nobody uses it. */
		kind: text({ enum: ["owner", "demo"] }).notNull(),
		createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
		/** When someone last opened it, to the hour. */
		lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }).notNull(),
		/** From here nobody can open it, and it is deleted bit by bit. */
		closedAt: integer("closed_at", { mode: "timestamp_ms" }),
		/** Retries and alerts use the short waits. Only a demo can have this. */
		spedUp: integer("sped_up", { mode: "boolean" }).notNull().default(false),
		/** The visitor's own Slack or Discord webhook. A secret. */
		alertUrl: text("alert_url"),
		/** A hash of where it was made from, for one day, to stop mass creation. */
		network: text(),
	},
	(table) => [index("sandboxes_by_age").on(table.createdAt)],
);

/** What opens a sandbox. Only hashes: a copy of this table opens nothing. */
export const sandboxKeys = sqliteTable(
	"sandbox_keys",
	{
		hash: text().primaryKey(),
		sandboxId: text("sandbox_id")
			.notNull()
			.references(() => sandboxes.id),
		/** `device` is a browser's cookie, `link` is the private link. */
		kind: text({ enum: ["device", "link"] }).notNull(),
		createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
	},
	(table) => [index("sandbox_keys_by_sandbox").on(table.sandboxId)],
);

/** What a demo received each day. Cloudflare's days start at midnight UTC. */
export const usage = sqliteTable(
	"usage",
	{
		sandboxId: text("sandbox_id")
			.notNull()
			.references(() => sandboxes.id),
		/** Such as "2026-12-25". */
		day: text().notNull(),
		events: integer().notNull().default(0),
		bytes: integer().notNull().default(0),
	},
	(table) => [primaryKey({ columns: [table.sandboxId, table.day] })],
);
