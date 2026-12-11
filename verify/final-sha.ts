import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { workspaceVersion } from "../src/lib/final-sha";

type FinalShaEvidence = { applicationSha: string; command: string; exit: number };

export function assertFinalSha(): void {
  const version = workspaceVersion();
  assert.equal(version.clean, true, "The workspace has unsaved changes; evidence cannot name a final saved version.");
  const evidence = JSON.parse(readFileSync(resolve(process.cwd(), "verify/final-sha-evidence.json"), "utf8")) as FinalShaEvidence;
  assert.match(evidence.applicationSha, /^[0-9a-f]{40}$/);
  assert.equal(evidence.exit, 0);
  if (evidence.applicationSha !== version.sha) {
    execFileSync("git", ["merge-base", "--is-ancestor", evidence.applicationSha, "HEAD"], { stdio: "ignore" });
    const changed = execFileSync("git", ["diff", "--name-only", `${evidence.applicationSha}..HEAD`], { encoding: "utf8" })
      .trim().split("\n").filter(Boolean);
    const allowed = changed.every((file) => file === "docs/EVIDENCE.md" || file.startsWith("verify/"));
    assert.equal(allowed, true, `Changes after the evidence version affect application code: ${changed.join(",")}`);
  }
  console.log("FINAL_SHA_OK", evidence.applicationSha.slice(0, 12), version.sha.slice(0, 12));
}
