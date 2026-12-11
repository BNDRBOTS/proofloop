import assert from "node:assert/strict";
import pg from "pg";

export async function runDatabaseUnit(): Promise<void> {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const version = (await client.query("SELECT version()")).rows[0].version as string;
    assert.match(version, /PostgreSQL 17/);
    const required = ["changes_void_old_runs", "code_versions_record_final", "verification_runs_check_passed", "verification_runs_enqueue_ship", "shipments_enforce_gate", "shipments_after_insert", "undos_enforce_gate", "undos_after_insert", "evidence_artifacts_hash", "evidence_artifacts_immutable"];
    const triggers = (await client.query("SELECT count(*)::int AS n FROM pg_trigger WHERE tgname = ANY($1::text[]) AND NOT tgisinternal", [required])).rows[0].n as number;
    assert.equal(triggers, required.length);
    const functions = (await client.query("SELECT count(*)::int AS n FROM pg_proc WHERE proname IN ('proofloop_claim_job','proofloop_complete_job','proofloop_expected_manifest')")).rows[0].n as number;
    assert.equal(functions, 3);
    const constraint = (await client.query("SELECT count(*)::int AS n FROM pg_constraint WHERE conname = 'notifications_plain_english'")).rows[0].n as number;
    assert.equal(constraint, 1);
    console.log("DATABASE_UNIT_OK", version.split(" on ")[0], `triggers ${triggers}`);
  } finally {
    await client.end();
  }
}
