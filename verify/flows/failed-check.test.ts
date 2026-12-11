import assert from "node:assert/strict";
import { pool } from "../../src/lib/db/client";
import { copy } from "../../src/lib/copy";
import { assertNoFailedJobs, drainWorker, enqueueRunVerification, insertChangeWithVersion, insertProjectWithContract } from "../harness/fixture";
import { gardenContract, makeGardenRemote } from "../harness/garden";

export async function runFailedCheckFlow(): Promise<void> {
  const modelUrl = process.env.PROOFLOOP_VERIFY_MODEL_URL;
  if (!modelUrl) throw new Error("The real helper service address is missing.");
  const contract = gardenContract("A phrase that is not here.");
  const remote = makeGardenRemote("failed-check", contract);
  const project = await insertProjectWithContract({ name: "failed-check", gitUrl: remote.bare, contract, modelUrl });
  const changeId = await insertChangeWithVersion({
    project, sha: remote.baseSha, requestText: "Show me a missing phrase.",
    status: "CHECKING", riskLevel: "ROUTINE", attempts: 3,
  });
  await enqueueRunVerification(changeId, remote.baseSha);
  await drainWorker("failed-check");
  const change = await pool.query<{ status: string; decision_kind: string | null; why_text: string | null }>("SELECT status, decision_kind, why_text FROM changes WHERE id = $1", [changeId]);
  assert.equal(change.rows[0]?.status, "NEEDS_DECISION");
  assert.equal(change.rows[0]?.decision_kind, "RETRY_OR_STOP");
  assert.equal(change.rows[0]?.why_text, copy.why.checksFailed);
  const run = await pool.query<{ id: string; status: string; failure_reason: string | null }>("SELECT id, status, failure_reason FROM verification_runs WHERE change_id = $1 ORDER BY created_at DESC LIMIT 1", [changeId]);
  assert.equal(run.rows[0]?.status, "FAILED");
  assert.ok(run.rows[0]?.failure_reason);
  const artifacts = await pool.query<{ n: number }>("SELECT count(*)::int AS n FROM evidence_artifacts WHERE run_id = $1", [run.rows[0].id]);
  assert.ok(artifacts.rows[0].n > 0);
  const shipments = await pool.query<{ n: number }>("SELECT count(*)::int AS n FROM shipments WHERE change_id = $1", [changeId]);
  assert.equal(shipments.rows[0].n, 0);
  await assertNoFailedJobs();
  console.log("FAILED_CHECK_FLOW_OK", `artifacts ${artifacts.rows[0].n}`);
}
