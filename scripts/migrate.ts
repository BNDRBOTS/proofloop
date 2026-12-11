import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";

const MIGRATION_VERSION = "0000_init";
const MIGRATION_FILE = resolve(process.cwd(), "src/lib/db/migrations/0000_init.sql");

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required.");
  const pool = new Pool({ connectionString, max: 1 });
  const client = await pool.connect();
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const existing = await client.query("SELECT version FROM schema_migrations WHERE version = $1", [MIGRATION_VERSION]);
    if (existing.rowCount && existing.rowCount > 0) {
      console.log(`MIGRATION_ALREADY_APPLIED ${MIGRATION_VERSION}`);
      return;
    }
    const sql = await readFile(MIGRATION_FILE, "utf8");
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [MIGRATION_VERSION]);
      await client.query("COMMIT");
      console.log(`MIGRATION_APPLIED ${MIGRATION_VERSION}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error("MIGRATION_FAILED", error);
  process.exitCode = 1;
});
