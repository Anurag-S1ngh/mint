import { createDb, type Database } from "@mint/db";

import { ENV } from "./env.server";

export function getDb(): Database {
	return createDb(ENV);
}
