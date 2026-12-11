import { execFileSync } from "node:child_process";

export type WorkspaceVersion = { sha: string; clean: boolean };

/** The exact saved version of a workspace, plus whether anything is unsaved. */
export function workspaceVersion(cwd = process.cwd()): WorkspaceVersion {
  const sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd, encoding: "utf8" }).trim();
  const status = execFileSync("git", ["status", "--porcelain"], { cwd, encoding: "utf8" }).trim();
  return { sha, clean: status.length === 0 };
}

export class FinalShaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FinalShaError";
  }
}

/** Evidence is valid only for a clean workspace at the exact saved version it names. */
export function assertEvidenceMatchesFinalSha(evidenceSha: string, cwd = process.cwd()): WorkspaceVersion {
  const version = workspaceVersion(cwd);
  if (!version.clean) throw new FinalShaError("The workspace has unsaved changes; evidence cannot name a final saved version.");
  if (version.sha !== evidenceSha) throw new FinalShaError(`Evidence names ${evidenceSha} but the final saved version is ${version.sha}.`);
  return version;
}
