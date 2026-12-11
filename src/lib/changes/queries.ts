import { pool } from "../db/client";
import { plainUserText } from "../copy";
import { readSealedRun, type StoredArtifact, type SealedRun } from "../evidence";
import type { ChangeRow, ContractRow, NoticeRow, ProjectRow, ShipmentRow, VerificationRunRow } from "./types";

export type ProjectListItem = ProjectRow & { change_count: number };
export type ChangeListItem = ChangeRow & { project_name: string };
export type RunListItem = {
  id: string;
  purpose: string;
  status: string;
  failure_reason: string | null;
  created_at: Date;
  manifest_hash: string | null;
};

export async function listProjectsForUser(userId: string): Promise<ProjectListItem[]> {
  const result = await pool.query<ProjectListItem>(
    `SELECT p.*, (SELECT count(*)::int FROM changes c WHERE c.project_id = p.id) AS change_count
       FROM projects p WHERE p.owner_user_id = $1 ORDER BY p.created_at DESC`,
    [userId],
  );
  return result.rows;
}

export async function listChangesForUser(userId: string): Promise<ChangeListItem[]> {
  const result = await pool.query<ChangeListItem>(
    `SELECT c.*, p.github_name AS project_name FROM changes c
       JOIN projects p ON p.id = c.project_id
      WHERE p.owner_user_id = $1 ORDER BY c.created_at DESC LIMIT 50`,
    [userId],
  );
  return result.rows.map((row) => ({ ...row, request_text: plainUserText(row.request_text) }));
}

export async function listNoticesForUser(userId: string): Promise<NoticeRow[]> {
  const result = await pool.query<NoticeRow>(
    "SELECT id, title, body, kind, change_id, read_at, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50",
    [userId],
  );
  return result.rows;
}

export async function getProjectPageData(projectId: string, userId: string): Promise<{
  project: ProjectRow;
  contract: ContractRow | null;
  changes: ChangeRow[];
} | null> {
  const projectResult = await pool.query<ProjectRow>("SELECT * FROM projects WHERE id = $1 AND owner_user_id = $2", [projectId, userId]);
  const project = projectResult.rows[0];
  if (!project) return null;
  const contractResult = await pool.query<ContractRow>(
    `SELECT * FROM verification_contracts WHERE project_id = $1
       AND status IN ('PROPOSED','AGREED','EXISTING') ORDER BY version DESC LIMIT 1`,
    [projectId],
  );
  const changesResult = await pool.query<ChangeRow>("SELECT * FROM changes WHERE project_id = $1 ORDER BY created_at DESC LIMIT 30", [projectId]);
  return {
    project,
    contract: contractResult.rows[0] ?? null,
    changes: changesResult.rows.map((row) => ({ ...row, request_text: plainUserText(row.request_text) })),
  };
}

export async function getChangePageData(changeId: string, userId: string): Promise<{
  change: ChangeRow;
  project: ProjectRow;
  runs: RunListItem[];
  shipment: ShipmentRow | null;
} | null> {
  const result = await pool.query<ChangeRow & { owner_user_id: string }>(
    `SELECT c.*, p.owner_user_id FROM changes c JOIN projects p ON p.id = c.project_id
      WHERE c.id = $1 AND p.owner_user_id = $2`,
    [changeId, userId],
  );
  const row = result.rows[0];
  if (!row) return null;
  const { owner_user_id: _owner, ...change } = row;
  const projectResult = await pool.query<ProjectRow>("SELECT * FROM projects WHERE id = $1", [change.project_id]);
  const runs = await pool.query<RunListItem>(
    `SELECT id, purpose, status, failure_reason, created_at, manifest_hash FROM verification_runs
      WHERE change_id = $1 ORDER BY created_at DESC`,
    [changeId],
  );
  const shipment = await pool.query<ShipmentRow>("SELECT * FROM shipments WHERE change_id = $1", [changeId]);
  return {
    change: { ...change, request_text: plainUserText(change.request_text) },
    project: projectResult.rows[0],
    runs: runs.rows,
    shipment: shipment.rows[0] ?? null,
  };
}

export async function getProofPageData(runId: string, userId: string): Promise<{
  run: SealedRun;
  artifacts: StoredArtifact[];
  changeId: string;
  purpose: string;
  status: string;
  failureReason: string | null;
} | null> {
  const owner = await pool.query<{ change_id: string; purpose: string; status: string; failure_reason: string | null }>(
    `SELECT r.change_id, r.purpose, r.status, r.failure_reason FROM verification_runs r
       JOIN changes c ON c.id = r.change_id JOIN projects p ON p.id = c.project_id
      WHERE r.id = $1 AND p.owner_user_id = $2`,
    [runId, userId],
  );
  if (!owner.rows[0]) return null;
  const sealed = await readSealedRun(runId);
  if (!sealed) return null;
  return {
    run: sealed.run,
    artifacts: sealed.artifacts,
    changeId: owner.rows[0].change_id,
    purpose: owner.rows[0].purpose,
    status: owner.rows[0].status,
    failureReason: owner.rows[0].failure_reason,
  };
}
