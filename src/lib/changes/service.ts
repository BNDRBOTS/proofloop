import { pool } from "../db/client";
import { decryptSecret, encryptSecret, newId } from "../crypto";
import { copy, plainUserText } from "../copy";
import { InternalError, UserFacingError } from "../errors";
import { GitHubClient } from "../github/client";
import { activeContract, proposeContract, recordExistingSuite, agreeToContract } from "../contract";
import { enqueueJob } from "../queue";
import { readLocalHead, type RemoteProject } from "./remote";
import { createNotification } from "./notifications";
import type { ChangeRow, ProjectRow } from "./types";

type UserKeyRow = { github_key_encrypted: string };

export async function getProject(projectId: string): Promise<ProjectRow> {
  const result = await pool.query<ProjectRow>("SELECT * FROM projects WHERE id = $1", [projectId]);
  const row = result.rows[0];
  if (!row) throw new UserFacingError("loadFailed", "opening this project");
  return row;
}

export async function getChange(changeId: string): Promise<ChangeRow> {
  const result = await pool.query<ChangeRow>("SELECT * FROM changes WHERE id = $1", [changeId]);
  const row = result.rows[0];
  if (!row) throw new UserFacingError("loadFailed", "opening this change");
  return row;
}

export async function getUserGitHubKey(userId: string): Promise<string> {
  const result = await pool.query<UserKeyRow>("SELECT github_key_encrypted FROM users WHERE id = $1", [userId]);
  if (!result.rows[0]?.github_key_encrypted) throw new InternalError("This person has no saved GitHub key.");
  return decryptSecret(result.rows[0].github_key_encrypted);
}

export async function githubClientForUser(userId: string): Promise<GitHubClient> {
  return new GitHubClient(await getUserGitHubKey(userId));
}

export async function projectRemote(projectId: string): Promise<{ project: ProjectRow; remote: RemoteProject; client: GitHubClient }> {
  const project = await getProject(projectId);
  const githubKey = await getUserGitHubKey(project.owner_user_id);
  const client = new GitHubClient(githubKey);
  const gitUrl = project.git_url ?? client.gitUrl(project.github_owner, project.github_name);
  return {
    project,
    remote: {
      gitUrl,
      owner: project.github_owner,
      name: project.github_name,
      defaultBranch: project.default_branch,
      githubKey,
    },
    client,
  };
}

export async function connectProject(input: {
  userId: string;
  owner: string;
  name: string;
  client: GitHubClient;
}): Promise<string> {
  const owner = input.owner.trim();
  const name = input.name.trim();
  if (!/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(name)) throw new UserFacingError("saveFailed", "connecting your project");
  const details = await input.client.project(owner, name);
  const id = newId("prj");
  const result = await pool.query<{ id: string }>(
    `INSERT INTO projects (id, owner_user_id, github_owner, github_name, default_branch, git_url)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (owner_user_id, github_owner, github_name)
     DO UPDATE SET default_branch = EXCLUDED.default_branch, git_url = EXCLUDED.git_url
     RETURNING id`,
    [id, input.userId, owner, name, details.defaultBranch, input.client.gitUrl(owner, name)],
  );
  const projectId = result.rows[0].id;
  await enqueueJob("PREPARE_PROJECT", { projectId }, `prepare-project:${projectId}:${details.baseSha}`);
  return projectId;
}

export async function prepareProject(projectId: string): Promise<void> {
  const { project, client } = await projectRemote(projectId);
  if (project.contract_status !== "NONE") return;
  const head = project.git_url && project.git_url !== client.gitUrl(project.github_owner, project.github_name)
    ? await readLocalHead(project.git_url, project.default_branch)
    : (await client.project(project.github_owner, project.github_name)).baseSha;
  const suite = await client.detectVerificationSuite(project.github_owner, project.github_name, head);
  const owned = await client.ownedTables(project.github_owner, project.github_name, head);
  await pool.query("UPDATE projects SET owned_tables = $2::text[] WHERE id = $1", [projectId, owned]);
  if (suite.exists && suite.contract) {
    await recordExistingSuite(projectId, suite.contract);
  } else {
    await proposeContract(projectId, "the changes you ask for");
    await createNotification({ userId: project.owner_user_id, kind: "CHECKS_PROPOSED" });
  }
}

export async function saveHelperDetails(input: {
  projectId: string;
  userId: string;
  helperName: string;
  helperKey: string;
  helperBaseUrl: string;
}): Promise<void> {
  const project = await getProject(input.projectId);
  if (project.owner_user_id !== input.userId) throw new UserFacingError("actionFailed", "saving your helper details");
  const baseUrl = (input.helperBaseUrl.trim() || process.env.PROOFLOOP_MODEL_BASE_URL || "").replace(/\/$/, "");
  if (!input.helperName.trim() || !input.helperKey.trim() || !/^https?:\/\//.test(baseUrl)) {
    throw new UserFacingError("saveFailed", "saving your helper details");
  }
  await pool.query("BEGIN");
  try {
    await pool.query(
      `INSERT INTO encrypted_secrets (project_id, kind, encrypted_value) VALUES ($1, 'HELPER', $2)
       ON CONFLICT (project_id, kind) DO UPDATE SET encrypted_value = EXCLUDED.encrypted_value`,
      [input.projectId, encryptSecret(input.helperKey.trim())],
    );
    await pool.query(
      "UPDATE projects SET helper_name = $2, helper_base_url = $3, helper_key_set = true WHERE id = $1",
      [input.projectId, input.helperName.trim(), baseUrl],
    );
    await pool.query("COMMIT");
  } catch (error) {
    await pool.query("ROLLBACK");
    throw error;
  }
}

export async function agreeChecks(projectId: string, contractId: string, userId: string): Promise<void> {
  const project = await getProject(projectId);
  if (project.owner_user_id !== userId) throw new UserFacingError("actionFailed", "saving your checks");
  await agreeToContract(projectId, contractId, userId);
}

export async function createChange(input: { projectId: string; userId: string; requestText: string }): Promise<string> {
  const project = await getProject(input.projectId);
  if (project.owner_user_id !== input.userId) throw new UserFacingError("actionFailed", "starting your change");
  const requestText = plainUserText(input.requestText);
  if (requestText.length < 3) throw new UserFacingError("saveFailed", "saving your words");
  const contract = await activeContract(project.id);
  const { remote, client } = await projectRemote(project.id);
  const baseSha = remote.gitUrl === client.gitUrl(project.github_owner, project.github_name)
    ? (await client.project(project.github_owner, project.github_name)).baseSha
    : await readLocalHead(remote.gitUrl, project.default_branch);
  const id = newId("chg");
  if (!contract) {
    await pool.query(
      `INSERT INTO changes (id, project_id, requested_by, request_text, status, base_sha, why_text)
       VALUES ($1, $2, $3, $4, 'NEEDS_CONTRACT', $5, $6)`,
      [id, project.id, input.userId, requestText, baseSha, copy.why.noChecksYet],
    );
    await createNotification({ userId: input.userId, change: await getChange(id), kind: "COULD_NOT_FINISH", bodyOverride: copy.why.noChecksYet });
    return id;
  }
  await pool.query(
    `INSERT INTO changes (id, project_id, requested_by, request_text, status, base_sha, contract_id)
     VALUES ($1, $2, $3, $4, 'PREPARING', $5, $6)`,
    [id, project.id, input.userId, requestText, baseSha, contract.id],
  );
  await enqueueJob("MAKE_CHANGE", { changeId: id }, `make-change:${id}:0`);
  return id;
}

export async function registerVerifiedVersion(changeId: string, sha: string): Promise<void> {
  await pool.query("INSERT INTO verified_versions (change_id, sha) VALUES ($1, $2) ON CONFLICT DO NOTHING", [changeId, sha]);
}

export async function recordCodeVersion(input: {
  changeId: string;
  sha: string;
  diffText: string;
  changedFiles: string[];
  ownedTables: string[];
  changedLines: number;
  deletedFiles: string[];
}): Promise<void> {
  await pool.query(
    `INSERT INTO code_versions (change_id, sha, diff_text, changed_files, owned_tables, changed_lines, deleted_files)
     VALUES ($1, $2, $3, $4::jsonb, $5::text[], $6, $7::text[])`,
    [input.changeId, input.sha, input.diffText, JSON.stringify(input.changedFiles), input.ownedTables, input.changedLines, input.deletedFiles],
  );
}

export async function modelConfigFor(projectId: string): Promise<{ baseUrl: string; apiKey: string; model: string }> {
  const project = await getProject(projectId);
  const result = await pool.query<{ encrypted_value: string }>(
    "SELECT encrypted_value FROM encrypted_secrets WHERE project_id = $1 AND kind = 'HELPER'",
    [projectId],
  );
  const baseUrl = project.helper_base_url ?? process.env.PROOFLOOP_MODEL_BASE_URL ?? "";
  const model = project.helper_name ?? "";
  if (!baseUrl || !model || !result.rows[0]) throw new InternalError("The helper details are not saved for this project.");
  return { baseUrl, apiKey: decryptSecret(result.rows[0].encrypted_value), model };
}

export async function recordDecision(input: {
  changeId: string;
  userId: string;
  choice: "SHIP" | "STOP" | "RETRY";
}): Promise<void> {
  const change = await getChange(input.changeId);
  const project = await getProject(change.project_id);
  if (project.owner_user_id !== input.userId) throw new UserFacingError("actionFailed", "saving your decision");
  if (change.status === "SHIPPED" || change.status === "UNDONE" || change.status === "STOPPED") throw new UserFacingError("actionFailed", "saving your decision");
  if (input.choice === "STOP") {
    await pool.query("UPDATE changes SET status = 'STOPPED', stop_reason = $2 WHERE id = $1", [change.id, "You asked me to stop this change."]);
    await enqueueJob("NOTIFY", { noticeKind: "STOPPED", changeId: change.id }, `notify-stopped:${change.id}`);
    return;
  }
  if (input.choice === "RETRY") {
    if (change.attempts >= 3) throw new UserFacingError("actionFailed", "starting another try");
    await pool.query("UPDATE changes SET status = 'WORKING', decision_kind = NULL WHERE id = $1", [change.id]);
    await enqueueJob("MAKE_CHANGE", { changeId: change.id }, `make-change:${change.id}:${change.attempts + 1}`);
    return;
  }
  if (change.risk_level !== "HIGH_RISK" || !change.final_sha || change.decision_kind !== "SHIP_OR_STOP") {
    throw new UserFacingError("actionFailed", "saving your decision");
  }
  const run = await pool.query<{ id: string }>(
    `SELECT id FROM verification_runs WHERE change_id = $1 AND sha = $2 AND purpose = 'CHANGE'
       AND status = 'PASSED' AND voided_at IS NULL ORDER BY created_at DESC LIMIT 1`,
    [change.id, change.final_sha],
  );
  if (!run.rows[0]) throw new UserFacingError("actionFailed", "saving your decision");
  const decisionId = newId("dec");
  await pool.query(
    `INSERT INTO decisions (id, change_id, sha, decided_by, choice, reason_key, why_text)
     VALUES ($1, $2, $3, $4, 'SHIP', $5, $6)`,
    [decisionId, change.id, change.final_sha, input.userId, change.why_key ?? "bigChange", change.why_text ?? copy.why.bigChange],
  );
  await pool.query("UPDATE changes SET status = 'CHECKING', decision_kind = NULL WHERE id = $1", [change.id]);
  await enqueueJob("AUTO_SHIP", { changeId: change.id, sha: change.final_sha, runId: run.rows[0].id, decisionId }, `auto-ship:${change.id}:${change.final_sha}`);
}

export async function requestUndo(changeId: string, userId: string): Promise<void> {
  const change = await getChange(changeId);
  const project = await getProject(change.project_id);
  if (project.owner_user_id !== userId) throw new UserFacingError("actionFailed", "starting the undo");
  const shipment = await pool.query<{ id: string }>("SELECT id FROM shipments WHERE change_id = $1 AND undone_at IS NULL", [changeId]);
  if (!shipment.rows[0]) throw new UserFacingError("actionFailed", "starting the undo");
  await enqueueJob("UNDO", { changeId, shipmentId: shipment.rows[0].id }, `undo:${changeId}`);
}

export async function markNoticeRead(noticeId: string, userId: string): Promise<void> {
  await pool.query("UPDATE notifications SET read_at = now() WHERE id = $1 AND user_id = $2", [noticeId, userId]);
}
