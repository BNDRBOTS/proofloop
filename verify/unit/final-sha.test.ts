import assert from "node:assert/strict";
import { assertEvidenceMatchesFinalSha, workspaceVersion } from "../../src/lib/final-sha";

export async function runFinalShaUnit(): Promise<void> {
  const version = workspaceVersion();
  assert.equal(version.clean, true, "The workspace must have no unsaved changes.");
  assert.match(version.sha, /^[0-9a-f]{40}$/);
  const checked = assertEvidenceMatchesFinalSha(version.sha);
  assert.equal(checked.sha, version.sha);
  console.log("FINAL_SHA_UNIT_OK", version.sha.slice(0, 12));
}
