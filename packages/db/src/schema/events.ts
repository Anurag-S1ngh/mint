import { sql } from "drizzle-orm";
import {
	blob,
	index,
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
		/**
		 * The sender's `secret_version` when it was last held. Empty on a held event
		 * means it was never checked: an older version of intake saved it.
		 */
		checkedVersion: integer("checked_version"),
		/** Bytes of body and headers while it is held. */
		heldSize: integer("held_size"),
		/** It was held, turned out genuine, and this event had already been accepted. */
		duplicateOf: text("duplicate_of"),
		/** When its deliveries were created. Verified but empty: the sweep does it. */
		deliveriesCreatedAt: integer("deliveries_created_at", {
			mode: "timestamp_ms",
		}),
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
		// One sandbox's events by time, without reading everyone else's.
		index("events_by_time").on(table.source, table.receivedAt),
		// Everything the recheck and the limit need, without reading the bodies.
		index("events_held")
			.on(table.source, table.checkedVersion, table.receivedAt, table.heldSize)
			.where(sql`${table.verifiedAt} is null and ${table.duplicateOf} is null`),
		index("events_without_deliveries")
			.on(table.receivedAt)
			.where(
				sql`${table.verifiedAt} is not null and ${table.deliveriesCreatedAt} is null`,
			),
	],
);
