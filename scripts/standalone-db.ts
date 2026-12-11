import { existsSync } from "node:fs";
import { resolve } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const dataDir = resolve(process.cwd(), ".proofloop-data/db");
const port = Number(process.env.PROOFLOOP_DB_PORT ?? 5432);
const user = "proofloop";
const password = "proofloop";
const database = "proofloop";

async function main(): Promise<void> {
  const server = new EmbeddedPostgres({
    databaseDir: dataDir,
    user,
    password,
    port,
    persistent: true,
    autoRehydrateSymlinks: true,
    onLog: () => {},
    onError: (message) => console.error("POSTGRES", message),
  });
  if (!existsSync(resolve(dataDir, "PG_VERSION"))) await server.initialise();
  await server.start();
  const admin = new pg.Client({ connectionString: `postgres://${user}:${password}@127.0.0.1:${port}/postgres` });
  await admin.connect();
  const found = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [database]);
  if (found.rowCount === 0) await admin.query(`CREATE DATABASE ${database}`);
  await admin.end();
  console.log(`POSTGRES_READY postgres://${user}:${password}@127.0.0.1:${port}/${database}`);
  const stop = async () => {
    await server.stop();
    process.exit(0);
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  await new Promise(() => {});
}

main().catch((error) => {
  console.error("POSTGRES_FAILED", error);
  process.exitCode = 1;
});
