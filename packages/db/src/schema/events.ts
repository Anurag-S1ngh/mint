import { sql } from "drizzle-orm";
import {
	blob,
	integer,
	sqliteTable,
	text,
	uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const events = sqliteTable(
	"events",
	{
		id: text().primaryKey(),
		source: text().notNull(),
		// The sender's own ID. On a held event it is only a claim.
		eventId: text("event_id"),
		receivedAt: integer("received_at", { mode: "timestamp_ms" }).notNull(),
		// Empty means held: saved, but never counted or delivered.
		verifiedAt: integer("verified_at", { mode: "timestamp_ms" }),
		heldReason: text("held_reason"),
		duplicates: integer().notNull().default(0),
		headers: text({ mode: "json" }).$type<Record<string, string>>().notNull(),
		// Exactly the body received, because signatures cover every byte. Intake stores
		// it as text when that is lossless and as raw bytes otherwise.
		body: blob({ mode: "buffer" }).notNull(),
	},
	(table) => [
		// Verified events only, so a forged copy can't block the genuine one.
		uniqueIndex("events_verified_once")
			.on(table.source, table.eventId)
			.where(sql`${table.verifiedAt} is not null`),
	],
);
