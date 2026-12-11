import { execFileSync } from "node:child_process";

function git(args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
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
