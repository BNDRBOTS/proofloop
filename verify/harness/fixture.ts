import { pool } from "../../src/lib/db/client";
import { encryptSecret, newId } from "../../src/lib/crypto";
import { contractHash, type VerificationContract } from "../../src/lib/contract";
import { canonicalManifest, manifestHash, readSealedRun, sealPassedRun, type EvidenceInput } from "../../src/lib/evidence";
import { enqueueJob } from "../../src/lib/queue";
import { runWorkerOnce } from "../../src/lib/changes/jobs";
import { setTimeout as sleep } from "node:timers/promises";

export async function resetDatabase(): Promise<void> {
  await pool.query(`TRUNCATE TABLE users, sessions, projects, encrypted_secrets, verification_contracts,
    changes, code_versions, verified_versions, verification_runs, evidence_artifacts, decisions,
    shipments, undos, jobs, notifications CASCADE`);
}

export type FixtureProject = { userId: string; projectId: string; contractId: string; contractHash: string };

export async function insertProjectWithContract(input: {
  name: string;
  gitUrl: string;
  contract: VerificationContract;
  modelUrl: string;
  status?: "AGREED" | "EXISTING" | "NONE";
}): Promise<FixtureProject> {
  const userId = newId("usr");
  const projectId = newId("prj");
  const contractId = newId("vc");
  const hash = contractHash(input.contract);
  const status = input.status ?? "EXISTING";
  await pool.query(
    `INSERT INTO users (id, github_id, github_login, display_name, github_key_encrypted)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, Math.floor(Math.random() * 1000000000), `owner-${input.name}`, `Owner ${input.name}`, encryptSecret("local-proof-key")],
  );
  await pool.query(
    `INSERT INTO projects (id, owner_user_id, github_owner, github_name, default_branch, git_url,
       helper_name, helper_base_url, helper_key_set, contract_status, owned_tables)
     VALUES ($1, $2, 'garden', $3, 'main', $4, 'tinyllama', $5, true, $6, '{}'::text[])`,
    [projectId, userId, input.name, input.gitUrl, input.modelUrl, status],
  );
  await pool.query(
    `INSERT INTO encrypted_secrets (project_id, kind, encrypted_value) VALUES ($1, 'HELPER', $2)`,
    [projectId, encryptSecret("local-helper-key")],
  );
  if (status !== "NONE") {
    await pool.query(
      `INSERT INTO verification_contracts (id, project_id, version, summary, steps, commands, start_command, contract_hash, status, agreed_at)
       VALUES ($1, $2, 1, $3, $4::jsonb, $5::jsonb, $6, $7, $8, now())`,
      [contractId, projectId, input.contract.summary, JSON.stringify(input.contract.steps), JSON.stringify(input.contract.commands), input.contract.startCommand, hash, status],
    );
  }
  return { userId, projectId, contractId, contractHash: hash };
}

export async function insertChangeWithVersion(input: {
  project: FixtureProject;
  sha: string;
  requestText: string;
  status: string;
  riskLevel: string;
  attempts: number;
  decisionKind?: string | null;
  whyText?: string | null;
  diffText?: string;
  changeId?: string;
  baseSha?: string;
}): Promise<string> {
  const changeId = input.changeId ?? newId("chg");
  await pool.query(
    `INSERT INTO changes (id, project_id, requested_by, request_text, status, base_sha, risk_level,
       risk_reasons, attempts, contract_id, decision_kind, why_text)
     VALUES ($1, $2, $3, $4, $5, $6, $7, '[]'::jsonb, $8, $9, $10, $11)`,
    [changeId, input.project.projectId, input.project.userId, input.requestText, input.status, input.baseSha ?? input.sha,
      input.riskLevel, input.attempts, input.project.contractId, input.decisionKind ?? null, input.whyText ?? null],
  );
  await pool.query(
    `INSERT INTO code_versions (change_id, sha, diff_text, changed_files, owned_tables, changed_lines, deleted_files)
     VALUES ($1, $2, $3, '["app/page.html"]'::jsonb, '{}'::text[], 1, '{}'::text[])`,
    [changeId, input.sha, input.diffText ?? "diff --git a/app/page.html b/app/page.html\n+one new line\n"],
  );
  return changeId;
}

export async function sourceRunId(): Promise<string> {
  const result = await pool.query<{ id: string }>(
    "SELECT id FROM verification_runs WHERE purpose = 'CHANGE' AND status = 'PASSED' AND voided_at IS NULL ORDER BY created_at DESC LIMIT 1",
  );
  if (!result.rows[0]) throw new Error("SOURCE_SEALED_RUN_MISSING");
  return result.rows[0].id;
}

export async function sealRunFromSource(input: {
  changeId: string;
  sha: string;
  project: FixtureProject;
  purpose?: "CHANGE" | "AFTER_SHIPPING" | "UNDO";
}): Promise<string> {
  const source = await readSealedRun(await sourceRunId());
  if (!source) throw new Error("SOURCE_EVIDENCE_MISSING");
  const runId = newId("run");
  await pool.query("INSERT INTO verified_versions (change_id, sha) VALUES ($1, $2) ON CONFLICT DO NOTHING", [input.changeId, input.sha]);
  await pool.query(
    `INSERT INTO verification_runs (id, change_id, sha, purpose, contract_id, contract_hash, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'PENDING')`,
    [runId, input.changeId, input.sha, input.purpose ?? "CHANGE", input.project.contractId, input.project.contractHash],
  );
  const artifacts = source.artifacts
    .filter((artifact) => artifact.kind !== "MANIFEST")
    .map((artifact) => ({ kind: artifact.kind, name: artifact.name, mimeType: artifact.mimeType, content: artifact.content })) as EvidenceInput[];
  await sealPassedRun({
    runId, exitCode: 0, commandOutput: source.run.commandOutput ?? "ALL_PASS",
    consoleNotes: source.run.consoleNotes, pagesOpened: source.run.pagesOpened,
    networkActivity: source.run.networkActivity, artifacts,
  });
  return runId;
}

export async function assertSealedRun(runId: string): Promise<string> {
  const sealed = await readSealedRun(runId);
  if (!sealed?.run.manifestHash) throw new Error(`SEALED_RUN_MISSING ${runId}`);
  if (manifestHash(sealed.artifacts) !== sealed.run.manifestHash) throw new Error(`MANIFEST_MISMATCH ${runId}`);
  if (canonicalManifest(sealed.artifacts).length === 0) throw new Error(`MANIFEST_EMPTY ${runId}`);
  const kinds = sealed.artifacts.map((artifact) => artifact.kind);
  if (!kinds.includes("SCREENSHOT") || !kinds.includes("MANIFEST")) throw new Error(`EVIDENCE_INCOMPLETE ${runId}`);
  return `${sealed.artifacts.length} artifacts ${sealed.run.manifestHash.slice(0, 12)}`;
}

export async function assertNoFailedJobs(): Promise<void> {
  const failed = await pool.query<{ type: string; last_error: string | null }>("SELECT type, last_error FROM jobs WHERE status = 'FAILED'");
  if (failed.rowCount && failed.rowCount > 0) {
    throw new Error(`FAILED_JOB ${failed.rows.map((row) => `${row.type}: ${row.last_error}`).join(" | ")}`);
  }
}

export async function drainWorker(label: string): Promise<void> {
  for (let i = 0; i < 30; i += 1) {
    await runWorkerOnce(`verify-${label}-${i}`);
    await assertNoFailedJobs();
    const ready = await pool.query<{ n: number }>("SELECT count(*)::int AS n FROM jobs WHERE status = 'READY'");
    if (ready.rows[0].n === 0) return;
    await sleep(200);
  }
  throw new Error("READY_JOBS_REMAIN");
}

export async function enqueueRunVerification(changeId: string, sha: string): Promise<void> {
  await enqueueJob("RUN_VERIFICATION", { changeId, sha }, `verify:${changeId}:${sha}`);
}
