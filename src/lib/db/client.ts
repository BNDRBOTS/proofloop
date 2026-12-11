import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { schema } from "./schema";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required. Start the standalone PostgreSQL 17 server first.");
}

export const pool = new Pool({ connectionString, max: 12 });
export const db = drizzle(pool, { schema });
export type Database = typeof db;

export async function closeDatabase(): Promise<void> {
  await pool.end();
}
