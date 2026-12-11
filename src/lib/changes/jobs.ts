import { resolve } from "node:path";
import { pool } from "../db/client";
import { newId } from "../crypto";
import { copy } from "../copy";
import { InternalError, logServerError, referenceId } from "../errors";
import { runAgentLoop } from "../agent/runtime";
import { activeContract } from "../contract";
import { classifyDiff } from "../risk";
import { createSandbox } from "../sandbox";
import type { Sandbox } from "../sandbox/types";
import { explainGate, recordHighRiskShipment, recordRoutineShipment } from "../merge-gate";
import { enqueueJob, drainJobs, type JobHandler, type JobType } from "../queue";
import { runVerification } from "../verification/runner";
import { publishCheckedChange, restoreLiveVersion, revertShippedChange, type RemoteProject } from "./remote";
import { createNotification, type NoticeKind } from "./notifications";
import {
  getChange, getProject, modelConfigFor, prepareProject, projectRemote,
  recordCodeVersion, registerVerifiedVersion,
} from "./service";
import type { ShipmentRow } from "./types";
import type { GitHubClient } from "../github/client";

function text(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) throw new InternalError("A job is missing a saved identifier.");
  return value;
}

function workspaceRoot(): string {
  return process.env.PROOFLOOP_WORKSPACE_ROOT ?? resolve(process.cwd(), ".scratch", "workspaces");
}

async function sandboxAt(remote: RemoteProject, changeId: string, sha: string, id: string): Promise<Sandbox> {
  return createSandbox({
    id,
    changeId,
    gitUrl: remote.gitUrl,
    baseSha: sha,
    githubPat: remote.gitUrl.startsWith("https://") ? remote.githubKey : undefined,
    workspaceRoot: workspaceRoot(),
  });
}

async function failureNotice(changeId: string, body: string): Promise<void> {
  const change = await getChange(changeId);
  await createNotification({ userId: change.requested_by, change, kind: "COULD_NOT_FINISH", bodyOverride: body });
}

const prepare: JobHandler = async (job) => {
  await prepareProject(text(job.payload.projectId));
};

const makeChange: JobHandler = async (job) => {
  const changeId = text(job.payload.changeId);
  const change = await getChange(changeId);
  if (change.attempts >= 3) throw new InternalError("Three tries have already been used.");
  const project = await getProject(change.project_id);
  const contract = await activeContract(project.id);
  if (!contract) {
    await pool.query("UPDATE changes SET status = 'NEEDS_CONTRACT', why_text = $2 WHERE id = $1", [changeId, copy.why.noChecksYet]);
    await failureNotice(changeId, copy.why.noChecksYet);
    return;
  }
  let model: { baseUrl: string; apiKey: string; model: string };
  try {
    model = await modelConfigFor(project.id);
  } catch {
    await pool.query("UPDATE changes SET status = 'NEEDS_HELP', why_text = $2 WHERE id = $1", [changeId, copy.why.helperMissing]);
    await failureNotice(changeId, copy.why.helperMissing);
    return;
  }
  await pool.query("UPDATE changes SET status = 'WORKING', attempts = attempts + 1 WHERE id = $1", [changeId]);
  const { remote } = await projectRemote(project.id);
  let sandbox: Sandbox | null = null;
  try {
    sandbox = await sandboxAt(remote, changeId, change.base_sha, `change-${changeId}-${change.attempts + 1}`);
    const earlier = await pool.query<{ failure_reason: string | null }>(
      "SELECT failure_reason FROM verification_runs WHERE change_id = $1 AND status = 'FAILED' ORDER BY created_at DESC LIMIT 1",
      [changeId],
    );
    const feedback = earlier.rows[0]?.failure_reason ? ` A previous check said: ${earlier.rows[0].failure_reason} Please fix the exact problem.` : "";
    await runAgentLoop({ requestText: change.request_text + feedback, projectName: project.github_name, sandbox, model, maxSteps: 12 });
    const saved = await sandbox.commit("Change made by ProofLoop");
    const risk = classifyDiff(saved.diffText, project.owned_tables);
    const whyKey = risk.whyKey;
    const whyText = whyKey ? copy.why[whyKey] : null;
    await recordCodeVersion({
      changeId,
      sha: saved.sha,
      diffText: saved.diffText,
      changedFiles: risk.analysis.files,
      ownedTables: risk.analysis.ownedTables,
      changedLines: risk.analysis.changedLines,
      deletedFiles: risk.analysis.deletedFiles,
    });
    await pool.query(
      `UPDATE changes SET status = 'CHECKING', risk_level = $2, risk_reasons = $3::jsonb,
              contract_id = $4, why_key = $5, why_text = $6, decision_kind = NULL
        WHERE id = $1`,
      [changeId, risk.level, JSON.stringify(risk.reasons), contract.id, whyKey, whyText],
    );
    await sandbox.push(`proofloop/${changeId}`);
    await enqueueJob("RUN_VERIFICATION", { changeId, sha: saved.sha }, `verify:${changeId}:${saved.sha}`);
  } catch (error) {
    const ref = referenceId();
    logServerError(ref, "making the change", error);
    const plain = copy.why.noChangeMade;
    await pool.query(
      `UPDATE changes SET status = 'NEEDS_DECISION', decision_kind = 'RETRY_OR_STOP', why_text = $2 WHERE id = $1`,
      [changeId, plain],
    );
    await failureNotice(changeId, `${plain} Ask us about ${ref} if it keeps happening.`);
  } finally {
    if (sandbox) await sandbox.dispose();
  }
};

const verifyChange: JobHandler = async (job) => {
  const changeId = text(job.payload.changeId);
  const sha = text(job.payload.sha);
  const change = await getChange(changeId);
  if (change.final_sha !== sha) throw new InternalError("The exact saved version changed before the check.");
  const project = await getProject(change.project_id);
  const contract = await activeContract(project.id);
  if (!contract) throw new InternalError("The agreed checks are missing.");
  const { remote } = await projectRemote(project.id);
  await registerVerifiedVersion(changeId, sha);
  const sandbox = await sandboxAt(remote, changeId, sha, `check-${newId("wsp")}`);
  try {
    const result = await runVerification({ changeId, sha, purpose: "CHANGE", contractId: contract.id, contract: contract.contract, sandbox });
    if (result.passed) {
      if (change.risk_level === "HIGH_RISK") {
        await pool.query(
          `UPDATE changes SET status = 'NEEDS_DECISION', decision_kind = 'SHIP_OR_STOP' WHERE id = $1`,
          [changeId],
        );
      }
      return;
    }
    const fresh = await getChange(changeId);
    if (result.unprovable) {
      await pool.query(
        `UPDATE changes SET status = 'NEEDS_DECISION', decision_kind = 'RETRY_OR_STOP', why_text = $2 WHERE id = $1`,
        [changeId, copy.why.cannotProve],
      );
      await failureNotice(changeId, copy.why.cannotProve);
    } else if (fresh.attempts < 3) {
      await pool.query("UPDATE changes SET status = 'WORKING' WHERE id = $1", [changeId]);
      await enqueueJob("MAKE_CHANGE", { changeId }, `make-change:${changeId}:${fresh.attempts + 1}`);
    } else {
      await pool.query(
        `UPDATE changes SET status = 'NEEDS_DECISION', decision_kind = 'RETRY_OR_STOP', why_text = $2 WHERE id = $1`,
        [changeId, copy.why.checksFailed],
      );
      await failureNotice(changeId, copy.why.checksFailed);
    }
  } finally {
    await sandbox.dispose();
  }
};

const autoShip: JobHandler = async (job) => {
  const changeId = text(job.payload.changeId);
  const runId = text(job.payload.runId);
  const sha = text(job.payload.sha);
  const change = await getChange(changeId);
  if (change.final_sha !== sha) throw new InternalError("The exact saved version changed before shipping.");
  const { project, remote, client } = await projectRemote(change.project_id);
  const gate = await explainGate(changeId, runId);
  if (!gate.allowed && change.risk_level !== "HIGH_RISK") throw new InternalError(gate.reason);
  const branch = `proofloop/${changeId}`;
  const mergeSha = await publishCheckedChange(remote, client, branch, sha, change.base_sha);
  try {
    await registerVerifiedVersion(changeId, mergeSha);
    if (change.risk_level === "HIGH_RISK") {
      const decisionId = text(job.payload.decisionId);
      const decision = await pool.query<{ decided_by: string }>("SELECT decided_by FROM decisions WHERE id = $1", [decisionId]);
      if (decision.rows[0]?.decided_by !== project.owner_user_id) throw new InternalError("The one-click decision is not from the owner.");
      await recordHighRiskShipment(changeId, runId, decisionId, mergeSha);
    } else {
      await recordRoutineShipment(changeId, runId, mergeSha);
    }
  } catch (error) {
    await restoreLiveVersion(remote, client, change.base_sha);
    throw error;
  }
};

async function shipmentFor(changeId: string): Promise<ShipmentRow> {
  const result = await pool.query<ShipmentRow>("SELECT * FROM shipments WHERE change_id = $1", [changeId]);
  if (!result.rows[0]) throw new InternalError("The shipment is missing.");
  return result.rows[0];
}

const postShipVerification: JobHandler = async (job) => {
  const changeId = text(job.payload.changeId);
  const mergeSha = text(job.payload.mergeSha);
  const shipment = await shipmentFor(changeId);
  if (shipment.undone_at) return;
  const change = await getChange(changeId);
  const project = await getProject(change.project_id);
  const contract = await activeContract(project.id);
  if (!contract) throw new InternalError("The agreed checks are missing.");
  const { remote } = await projectRemote(project.id);
  await registerVerifiedVersion(changeId, mergeSha);
  const sandbox = await sandboxAt(remote, changeId, mergeSha, `after-${newId("wsp")}`);
  try {
    const result = await runVerification({ changeId, sha: mergeSha, purpose: "AFTER_SHIPPING", contractId: contract.id, contract: contract.contract, sandbox });
    await pool.query("UPDATE shipments SET post_ship_run_id = $2 WHERE change_id = $1", [changeId, result.runId]);
    await createNotification({ userId: change.requested_by, change, kind: result.passed ? "AFTER_SHIPPING_PASSED" : "AFTER_SHIPPING_FAILED" });
  } finally {
    await sandbox.dispose();
  }
};

const undoChange: JobHandler = async (job) => {
  const changeId = text(job.payload.changeId);
  const shipmentId = text(job.payload.shipmentId);
  const shipment = await shipmentFor(changeId);
  if (shipment.id !== shipmentId || shipment.undone_at || !shipment.merge_sha) throw new InternalError("This change is not ready to undo.");
  const change = await getChange(changeId);
  const project = await getProject(change.project_id);
  const contract = await activeContract(project.id);
  if (!contract) throw new InternalError("The agreed checks are missing.");
  const { remote, client } = await projectRemote(project.id);
  const revertSha = await revertShippedChange(remote, client, shipment.merge_sha);
  await registerVerifiedVersion(changeId, revertSha);
  const sandbox = await sandboxAt(remote, changeId, revertSha, `undo-${newId("wsp")}`);
  try {
    const result = await runVerification({ changeId, sha: revertSha, purpose: "UNDO", contractId: contract.id, contract: contract.contract, sandbox });
    if (!result.passed) {
      await createNotification({ userId: change.requested_by, change, kind: "COULD_NOT_FINISH", bodyOverride: copy.notice.undoCheckFailedBody });
      return;
    }
    await pool.query(
      `INSERT INTO undos (change_id, shipment_id, revert_sha, verification_run_id) VALUES ($1, $2, $3, $4)`,
      [changeId, shipment.id, revertSha, result.runId],
    );
  } finally {
    await sandbox.dispose();
  }
};

const notify: JobHandler = async (job) => {
  const kind = text(job.payload.noticeKind) as NoticeKind;
  const changeId = typeof job.payload.changeId === "string" ? job.payload.changeId : null;
  if (changeId) {
    const change = await getChange(changeId);
    await createNotification({ userId: change.requested_by, change, kind });
  } else {
    const userId = text(job.payload.userId);
    await createNotification({ userId, kind, bodyOverride: typeof job.payload.body === "string" ? job.payload.body : undefined });
  }
};

const handlers: Partial<Record<JobType, JobHandler>> = {
  PREPARE_PROJECT: prepare,
  DRAFT_CONTRACT: prepare,
  MAKE_CHANGE: makeChange,
  RUN_VERIFICATION: verifyChange,
  AUTO_SHIP: autoShip,
  POST_SHIP_VERIFICATION: postShipVerification,
  UNDO: undoChange,
  NOTIFY: notify,
};

/** Process all ready work with real handlers. The durable queue is the only coordinator. */
export async function runWorkerOnce(workerId = `worker-${newId("w")}`): Promise<number> {
  return drainJobs(workerId, handlers);
}
