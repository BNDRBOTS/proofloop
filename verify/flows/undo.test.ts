import assert from "node:assert/strict";
import { pool } from "../../src/lib/db/client";
import { assertSealedRun } from "../harness/fixture";

export async function runUndoFlow(): Promise<void> {
  const undo = await pool.query<{ change_id: string; revert_sha: string; verification_run_id: string }>("SELECT * FROM undos LIMIT 1");
  assert.ok(undo.rows[0]);
  const shipment = await pool.query<{ undone_at: Date | null }>("SELECT undone_at FROM shipments WHERE change_id = $1", [undo.rows[0].change_id]);
  assert.ok(shipment.rows[0]?.undone_at);
  const change = await pool.query<{ status: string }>("SELECT status FROM changes WHERE id = $1", [undo.rows[0].change_id]);
  assert.equal(change.rows[0]?.status, "UNDONE");
  const evidence = await assertSealedRun(undo.rows[0].verification_run_id);
  console.log("UNDO_FLOW_OK", `reverted ${undo.rows[0].revert_sha.slice(0, 12)}`, evidence);
}
