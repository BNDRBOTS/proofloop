import assert from "node:assert/strict";
import { pool } from "../../src/lib/db/client";
import { newId } from "../../src/lib/crypto";
import { enqueueJob } from "../../src/lib/queue";
import { requestUndo } from "../../src/lib/changes/service";
import { readRemoteFile, makeGardenRemote } from "../harness/garden";
import { assertNoFailedJobs, assertSealedRun, drainWorker, insertProjectWithContract, resetDatabase } from "../harness/fixture";

export async function runPipelineFlow(): Promise<void> {
  const modelUrl = process.env.PROOFLOOP_VERIFY_MODEL_URL;
  if (!modelUrl) throw new Error("The real helper service address is missing.");
  await resetDatabase();
  const remote = makeGardenRemote("pipeline");
  const project = await insertProjectWithContract({ name: "pipeline", gitUrl: remote.bare, contract: remote.contract, modelUrl });
  const changeId = newId("chg");
  await pool.query(
    `INSERT INTO changes (id, project_id, requested_by, request_text, status, base_sha, contract_id)
     VALUES ($1, $2, $3, $4, 'PREPARING', $5, $6)`,
    [changeId, project.projectId, project.userId, "Change the welcome heading to Welcome to the garden.", remote.baseSha, project.contractId],
  );
  await enqueueJob("MAKE_CHANGE", { changeId }, `make-change:${changeId}:0`);
  await drainWorker("pipeline");
  const shipped = await pool.query<{ status: string; final_sha: string; risk_level: string; merge_sha: string; decision_id: string | null; post_ship_run_id: string | null }>(
    `SELECT c.status, c.final_sha, c.risk_level, s.merge_sha, s.decision_id, s.post_ship_run_id
       FROM changes c JOIN shipments s ON s.change_id = c.id WHERE c.id = $1`, [changeId],
  );
  const row = shipped.rows[0];
  assert.ok(row);
  assert.equal(row.status, "SHIPPED");
  assert.equal(row.risk_level, "ROUTINE");
  assert.equal(row.decision_id, null);
  assert.ok(row.merge_sha);
  assert.ok(row.post_ship_run_id);
  assert.match(readRemoteFile(remote.bare, "app/page.html"), /Welcome to the garden\./);
  const changeEvidence = await assertSealedRunByPurpose("CHANGE");
  const afterEvidence = await assertSealedRunByPurpose("AFTER_SHIPPING");
  await requestUndo(changeId, project.userId);
  await drainWorker("pipeline-undo");
  const undone = await pool.query<{ status: string; undone_at: Date | null }>(
    "SELECT c.status, s.undone_at FROM changes c JOIN shipments s ON s.change_id = c.id WHERE c.id = $1", [changeId],
  );
  assert.equal(undone.rows[0].status, "UNDONE");
  assert.ok(undone.rows[0].undone_at);
  assert.match(readRemoteFile(remote.bare, "app/page.html"), /Welcome to ProofLoop\./);
  const undoEvidence = await assertSealedRunByPurpose("UNDO");
  await assertNoFailedJobs();
  console.log("PIPELINE_FLOW_OK", `base ${remote.baseSha.slice(0, 12)}`, `final ${row.final_sha.slice(0, 12)}`, `live ${row.merge_sha.slice(0, 12)}`);
  console.log("PIPELINE_EVIDENCE_OK", changeEvidence, afterEvidence, undoEvidence);
}

async function assertSealedRunByPurpose(purpose: string): Promise<string> {
  const result = await pool.query<{ id: string }>(
    "SELECT id FROM verification_runs WHERE purpose = $1 AND status = 'PASSED' AND exit_code = 0 ORDER BY created_at DESC LIMIT 1", [purpose],
  );
  if (!result.rows[0]) throw new Error(`NO_SEALED_${purpose}`);
  return assertSealedRun(result.rows[0].id);
}
