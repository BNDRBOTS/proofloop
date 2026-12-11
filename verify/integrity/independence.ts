import { execFileSync } from "node:child_process";

function git(args: string[], cwd?: string): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

export function assertIndependence(): { commits: number; verifyCommits: number } {
  const root = git(["rev-list", "--max-parents=0", "HEAD"]).split("\n")[0];
  const commits = git(["log", "--format=%H", `${root}..HEAD`]).split("\n").filter(Boolean);
  let verifyCommits = 0;
  for (const sha of commits) {
    const files = git(["diff-tree", "--no-commit-id", "--name-only", "-r", sha]).split("\n").filter(Boolean);
    const verification = files.filter((file) => file.startsWith("verify/"));
    const application = files.filter((file) => file.startsWith("src/"));
    if (verification.length > 0) verifyCommits += 1;
    if (verification.length > 0 && application.length > 0) {
      throw new Error(`VERIFICATION_INDEPENDENCE_FAILED ${sha.slice(0, 12)} ${application.join(",")}`);
    }
  }
  return { commits: commits.length, verifyCommits };
}

/** Files written by the last saved version itself. For a merge, only files changed against every parent count. */
export function lastSavedVersionFiles(cwd = process.cwd()): string[] {
  const parents = git(["rev-list", "--parents", "-n", "1", "HEAD"], cwd).trim().split(/\s+/).slice(1);
  if (parents.length === 0) return git(["show", "--pretty=", "--name-only", "HEAD"], cwd).trim().split("\n").filter(Boolean);
  const sets = parents.map((parent) => new Set(
    git(["diff", "--name-only", parent, "HEAD"], cwd).trim().split("\n").filter(Boolean),
  ));
  let files = [...sets[0]];
  for (const set of sets.slice(1)) files = files.filter((file) => set.has(file));
  return files.sort();
}

/** I3 forbids one saved version from writing both application code and the verification suite. */
export function lastCommitIndependence(files: string[]): {
  ok: boolean;
  applicationFiles: string[];
  verificationFiles: string[];
} {
  const applicationFiles = files.filter((file) => file.startsWith("src/"));
  const verificationFiles = files.filter((file) => file.startsWith("verify/"));
  return { ok: applicationFiles.length === 0 || verificationFiles.length === 0, applicationFiles, verificationFiles };
}
