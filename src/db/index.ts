import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { getDatabaseUrl } from "../server/environment";
import * as schema from "./schema";

// Neon HTTP driver: no multi-statement interactive transactions — do not
// depend on db.transaction() anywhere in this codebase.
const sql = neon(getDatabaseUrl());

export const db = drizzle(sql, { schema });
export { schema };
