import { SEARCHABLE } from "./details";

export type Search = {
	/** Part of a name, email, order number or event ID. */
	text?: string;
	app?: string;
	status?: "waiting" | "needs_you" | "delivered" | "held";
	/** Arrival time in milliseconds, `to` not included. */
	from?: number;
	to?: number;
};

export const NEWEST_FIRST = "e.received_at DESC, e.id DESC";

/**
 * SQL for the IDs of the newest matches in a sandbox, where ?1 is the sandbox.
 * It goes through each sender on its own: that way the index gives the newest
 * first, and a page costs the same however many events there are.
 */
export function matching(
	search: Search,
	most: number,
	after?: { received_at: number; id: string },
) {
	const values: (string | number)[] = [];
	const value = (one: string | number) => `?${values.push(one) + 1}`;
	const where: string[] = [];

	if (after) {
		const at = value(after.received_at);
		// The first part is what the index understands.
		where.push(`e.received_at <= ${at}`);
		where.push(`(e.received_at, e.id) < (${at}, ${value(after.id)})`);
	}
	if (search.from !== undefined) {
		where.push(`e.received_at >= ${value(search.from)}`);
	}
	if (search.to !== undefined) {
		where.push(`e.received_at < ${value(search.to)}`);
	}
	if (search.status === "held") {
		where.push("e.verified_at IS NULL AND e.duplicate_of IS NULL");
	} else if (search.status || search.app) {
		const which = [
			search.app && `app_id = ${value(search.app)}`,
			search.status && `status = ${value(search.status)}`,
			// Nobody can do anything about those of a removed app.
			search.status === "needs_you" &&
				"app_id NOT IN (SELECT id FROM apps WHERE sandbox_id = ?1 AND removed_at IS NOT NULL)",
		].filter(Boolean);
		where.push(`EXISTS (SELECT 1 FROM deliveries
			WHERE event_id = e.id AND ${which.join(" AND ")})`);
	}
	if (search.text) {
		// What a person types is never a pattern.
		const text = search.text.replace(/[\\%_]/g, "\\$&");
		where.push(`${SEARCHABLE} LIKE ${value(`%${text}%`)} ESCAPE '\\'`);
	}

	const newest = (kind: string) => `SELECT * FROM (
		SELECT e.id, e.received_at FROM events e
		WHERE ${[
			`e.source = (SELECT source FROM senders
				WHERE sandbox_id = ?1 AND kind = '${kind}')`,
			...where,
		].join(" AND ")}
		ORDER BY ${NEWEST_FIRST} LIMIT ${most})`;
	return {
		sql: `SELECT id FROM (${newest("stripe")} UNION ALL ${newest("test")}
			ORDER BY received_at DESC, id DESC LIMIT ${most})`,
		values,
	};
}
