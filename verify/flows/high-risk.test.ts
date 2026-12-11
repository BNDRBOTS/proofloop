import assert from "node:assert/strict";
import { pool } from "../../src/lib/db/client";
import { newId } from "../../src/lib/crypto";
import { copy } from "../../src/lib/copy";
import { recordHighRiskShipment, recordRoutineShipment } from "../../src/lib/merge-gate";
import { recordDecision } from "../../src/lib/changes/service";
import { assertNoFailedJobs, assertSealedRun, drainWorker, insertChangeWithVersion, insertProjectWithContract, sealRunFromSource } from "../harness/fixture";
import { changedPage, createBranchWithPage, makeGardenRemote, readRemoteFile } from "../harness/garden";

export async function runHighRiskFlow(): Promise<void> {
  const modelUrl = process.env.PROOFLOOP_VERIFY_MODEL_URL;
  if (!modelUrl) throw new Error("The real helper service address is missing.");
  const remote = makeGardenRemote("high-risk");
  const project = await insertProjectWithContract({ name: "high-risk", gitUrl: remote.bare, contract: remote.contract, modelUrl });
  const changeId = newId("chg");
  const branch = `proofloop/${changeId}`;
  const sha = createBranchWithPage(remote.bare, branch, changedPage, remote.root);
  await insertChangeWithVersion({
    project, changeId, sha, requestText: "Change the welcome heading carefully.",
    status: "NEEDS_DECISION", riskLevel: "HIGH_RISK", attempts: 1,
    decisionKind: "SHIP_OR_STOP", whyText: copy.why.bigChange,
    baseSha: remote.baseSha,
    diffText: "diff --git a/src/auth.ts b/src/auth.ts\n+one line\n",
  });
  const runId = await sealRunFromSource({ changeId, sha, project });
  await assert.rejects(() => recordRoutineShipment(changeId, runId, "not-shipped"));
  await assert.rejects(() => recordHighRiskShipment(changeId, runId, newId("dec"), "not-shipped"));
  await recordDecision({ changeId, userId: project.userId, choice: "SHIP" });
  await drainWorker("high-risk");
  const shipment = await pool.query<{ decision_id: string | null; merge_sha: string | null; post_ship_run_id: string | null }>(
    "SELECT decision_id, merge_sha, post_ship_run_id FROM shipments WHERE change_id = $1", [changeId],
  );
  assert.ok(shipment.rows[0]?.decision_id);
  assert.equal(shipment.rows[0]?.merge_sha, sha);
  assert.ok(shipment.rows[0]?.post_ship_run_id);
  const change = await pool.query<{ status: string }>("SELECT status FROM changes WHERE id = $1", [changeId]);
  assert.equal(change.rows[0]?.status, "SHIPPED");
  assert.match(readRemoteFile(remote.bare, "app/page.html"), /Welcome to the garden\./);
  assert.ok(await assertSealedRun(shipment.rows[0]!.post_ship_run_id!));
  await assertNoFailedJobs();
  console.log("HIGH_RISK_FLOW_OK", `decision ${shipment.rows[0].decision_id.slice(-8)}`, `live ${sha.slice(0, 12)}`);
}
