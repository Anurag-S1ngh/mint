import { blob, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const events = sqliteTable("events", {
	id: text().primaryKey(),
	source: text().notNull(),
	receivedAt: integer("received_at", { mode: "timestamp_ms" }).notNull(),
	headers: text({ mode: "json" }).$type<Record<string, string>>().notNull(),
	// Raw bytes, not text or JSON: signatures only match the exact body received.
	body: blob({ mode: "buffer" }).notNull(),
});
