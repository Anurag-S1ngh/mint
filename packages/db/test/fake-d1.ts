import { Database, type SQLQueryBindings } from "bun:sqlite";
import { readdirSync, readFileSync } from "node:fs";

const MIGRATIONS = `${import.meta.dir}/../src/migrations`;

/** The real migrations, so hand-written SQL can't drift from the schema. */
export function migrations() {
	return readdirSync(MIGRATIONS)
		.filter((name) => !name.startsWith("."))
		.sort()
		.map((name) => readFileSync(`${MIGRATIONS}/${name}/migration.sql`, "utf8"));
}

export function migratedDatabase() {
	const sqlite = new Database(":memory:");
	for (const migration of migrations()) sqlite.run(migration);
	// As in D1.
	sqlite.run("PRAGMA foreign_keys = ON");
	return sqlite;
}

type Statement = { sql: string; values: unknown[] };

/**
 * D1's interface over a local SQLite database. `beforeCall` and `afterCall` run
 * around every trip to the database, so tests can crash at any point.
 */
export function asD1(
	sqlite: Database,
	hooks: { beforeCall?: () => void; afterCall?: () => void } = {},
) {
	const rows = ({ sql, values }: Statement) =>
		sqlite
			.query(sql)
			.all(
				...(values.map((value) =>
					value instanceof ArrayBuffer ? new Uint8Array(value) : value,
				) as SQLQueryBindings[]),
			);
	const trip = async <T>(work: () => T) => {
		hooks.beforeCall?.();
		const result = work();
		hooks.afterCall?.();
		return result;
	};
	const statement = (sql: string, values: unknown[] = []) => ({
		sql,
		values,
		bind: (...bound: unknown[]) => statement(sql, bound),
		all: () => trip(() => ({ results: rows({ sql, values }) })),
		first: () => trip(() => rows({ sql, values })[0] ?? null),
		run: () => trip(() => ({ results: rows({ sql, values }) })),
	});
	return {
		prepare: (sql: string) => statement(sql),
		batch: (statements: Statement[]) =>
			trip(() =>
				sqlite.transaction(() =>
					statements.map((s) => ({ results: rows(s) })),
				)(),
			),
	} as unknown as D1Database;
}
