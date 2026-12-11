import assert from "node:assert/strict";
import { pool } from "../../src/lib/db/client";
import { copy } from "../../src/lib/copy";
import { assertNoFailedJobs, drainWorker, enqueueRunVerification, insertChangeWithVersion, insertProjectWithContract } from "../harness/fixture";
import { gardenContract, makeGardenRemote } from "../harness/garden";

export async function runUnprovableFlow(): Promise<void> {
  const modelUrl = process.env.PROOFLOOP_VERIFY_MODEL_URL;
  if (!modelUrl) throw new Error("The real helper service address is missing.");
  const contract = gardenContract("The garden gate is open", false);
  const remote = makeGardenRemote("unprovable", contract);
  const project = await insertProjectWithContract({ name: "unprovable", gitUrl: remote.bare, contract, modelUrl });
  const changeId = await insertChangeWithVersion({
    project, sha: remote.baseSha, requestText: "Show me a check without pictures.",
    status: "CHECKING", riskLevel: "ROUTINE", attempts: 3,
  });
  await enqueueRunVerification(changeId, remote.baseSha);
  await drainWorker("unprovable");
  const change = await pool.query<{ status: string; why_text: string | null }>("SELECT status, why_text FROM changes WHERE id = $1", [changeId]);
  assert.equal(change.rows[0]?.status, "NEEDS_DECISION");
  assert.equal(change.rows[0]?.why_text, copy.why.cannotProve);
  const run = await pool.query<{ id: string; status: string }>("SELECT id, status FROM verification_runs WHERE change_id = $1 ORDER BY created_at DESC LIMIT 1", [changeId]);
  assert.equal(run.rows[0]?.status, "FAILED");
  const screenshots = await pool.query<{ n: number }>("SELECT count(*)::int AS n FROM evidence_artifacts WHERE run_id = $1 AND kind = 'SCREENSHOT'", [run.rows[0].id]);
  assert.equal(screenshots.rows[0].n, 0);
  await assertNoFailedJobs();
  console.log("UNPROVABLE_FLOW_OK", `run ${run.rows[0].id.slice(-8)}`);
}
