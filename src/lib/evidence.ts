import { pool } from "./db/client";
import { newId, sha256 } from "./crypto";
import { FinalShaError } from "./final-sha";

export type EvidenceKind = "SCREENSHOT" | "NOTE" | "LOG" | "NETWORK" | "MANIFEST";

export type EvidenceInput = {
  kind: Exclude<EvidenceKind, "MANIFEST">;
  name: string;
  mimeType: string;
  content: Buffer;
};

export type StoredArtifact = {
  id: string;
  kind: EvidenceKind;
  name: string;
  mimeType: string;
  content: Buffer;
  sha256: string;
};

export type SealedRun = {
  id: string;
  sha: string;
  status: string;
  exitCode: number | null;
  commandOutput: string | null;
  consoleNotes: unknown[];
  pagesOpened: unknown[];
  networkActivity: unknown[];
  manifestHash: string | null;
};

/** Canonical, deterministic text over all non-manifest artifacts. */
export function canonicalManifest(artifacts: Pick<StoredArtifact, "kind" | "name" | "sha256">[]): string {
  return artifacts
    .filter((artifact) => artifact.kind !== "MANIFEST")
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind) || a.sha256.localeCompare(b.sha256))
    .map((artifact) => `${artifact.kind}  ${artifact.name}  ${artifact.sha256}`)
    .join("\n");
}

export function manifestHash(artifacts: Pick<StoredArtifact, "kind" | "name" | "sha256">[]): string {
  return sha256(canonicalManifest(artifacts));
}

/** Write every picture, note, log and network record, then seal the run with its manifest. */
export async function sealPassedRun(input: {
  runId: string;
  exitCode: number;
  commandOutput: string;
  consoleNotes: unknown[];
  pagesOpened: unknown[];
  networkActivity: unknown[];
  artifacts: EvidenceInput[];
}): Promise<{ manifestHash: string; artifacts: StoredArtifact[] }> {
  if (input.exitCode !== 0) throw new FinalShaError("A passed check must have finished cleanly.");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const stored: StoredArtifact[] = [];
    for (const artifact of input.artifacts.filter((item) => item.content.length > 0)) {
      const id = newId("art");
      const digest = sha256(artifact.content);
      await client.query(
        `INSERT INTO evidence_artifacts (id, run_id, kind, name, mime_type, content, sha256)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [id, input.runId, artifact.kind, artifact.name, artifact.mimeType, artifact.content, digest],
      );
      stored.push({ id, kind: artifact.kind, name: artifact.name, mimeType: artifact.mimeType, content: artifact.content, sha256: digest });
    }
    const manifest = canonicalManifest(stored);
    const digest = sha256(Buffer.from(manifest, "utf8"));
    await client.query(
      `INSERT INTO evidence_artifacts (id, run_id, kind, name, mime_type, content, sha256)
       VALUES ($1, $2, 'MANIFEST', 'manifest.txt', 'text/plain', $3, $4)`,
      [newId("art"), input.runId, Buffer.from(manifest, "utf8"), digest],
    );
    await client.query(
      `UPDATE verification_runs
          SET status = 'PASSED', exit_code = $2, command_output = $3,
              console_notes = $4::jsonb, pages_opened = $5::jsonb, network_activity = $6::jsonb,
              manifest_hash = $7, completed_at = now()
        WHERE id = $1`,
      [input.runId, input.exitCode, input.commandOutput, JSON.stringify(input.consoleNotes), JSON.stringify(input.pagesOpened), JSON.stringify(input.networkActivity), digest],
    );
    await client.query("COMMIT");
    return { manifestHash: digest, artifacts: stored };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function readSealedRun(runId: string): Promise<{ run: SealedRun; artifacts: StoredArtifact[] } | null> {
  const runResult = await pool.query<SealedRun>(
    `SELECT id, sha, status, exit_code AS "exitCode", command_output AS "commandOutput",
            console_notes AS "consoleNotes", pages_opened AS "pagesOpened",
            network_activity AS "networkActivity", manifest_hash AS "manifestHash"
       FROM verification_runs WHERE id = $1`,
    [runId],
  );
  const run = runResult.rows[0];
  if (!run) return null;
  const artifactsResult = await pool.query<StoredArtifact>(
    `SELECT id, kind, name, mime_type AS "mimeType", content, sha256
       FROM evidence_artifacts WHERE run_id = $1 ORDER BY name, kind`,
    [runId],
  );
  return { run, artifacts: artifactsResult.rows };
}

/** Record a failed check with whatever real evidence was captured. No manifest is needed for a failure. */
export async function recordFailedRun(input: {
  runId: string;
  exitCode: number;
  commandOutput: string;
  consoleNotes: unknown[];
  pagesOpened: unknown[];
  networkActivity: unknown[];
  failureReason: string;
  artifacts: EvidenceInput[];
}): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const artifact of input.artifacts.filter((item) => item.content.length > 0)) {
      await client.query(
        `INSERT INTO evidence_artifacts (id, run_id, kind, name, mime_type, content, sha256)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [newId("art"), input.runId, artifact.kind, artifact.name, artifact.mimeType, artifact.content, sha256(artifact.content)],
      );
    }
    await client.query(
      `INSERT INTO evidence_artifacts (id, run_id, kind, name, mime_type, content, sha256)
       VALUES ($1, $2, 'NOTE', 'what-happened.txt', 'text/plain', $3, $4)`,
      [newId("art"), input.runId, Buffer.from(input.failureReason, "utf8"), sha256(Buffer.from(input.failureReason, "utf8"))],
    );
    await client.query(
      `UPDATE verification_runs
          SET status = 'FAILED', exit_code = $2, command_output = $3,
              console_notes = $4::jsonb, pages_opened = $5::jsonb, network_activity = $6::jsonb,
              failure_reason = $7, completed_at = now()
        WHERE id = $1`,
      [input.runId, input.exitCode, input.commandOutput, JSON.stringify(input.consoleNotes), JSON.stringify(input.pagesOpened), JSON.stringify(input.networkActivity), input.failureReason],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
