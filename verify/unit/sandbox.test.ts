import assert from "node:assert/strict";
import { resolve } from "node:path";
import { createSandbox } from "../../src/lib/sandbox";
import { makeGardenRemote } from "../harness/garden";

export async function runSandboxUnit(): Promise<void> {
  process.env.PROOFLOOP_SANDBOX = "local";
  const remote = makeGardenRemote("sandbox-unit");
  const sandbox = await createSandbox({
    id: "sandbox-unit",
    changeId: "sandbox-unit",
    gitUrl: remote.bare,
    baseSha: remote.baseSha,
    workspaceRoot: resolve(remote.root, "workspaces"),
  });
  try {
    await assert.rejects(() => sandbox.writeFile("../outside.txt", "no"), /outside/i);
    await assert.rejects(() => sandbox.readFile("verify/contract.json"), /checks/i);
    await assert.rejects(() => sandbox.runCommand("cat verify/contract.json"), /checks/i);
    assert.ok((await sandbox.listFiles()).includes("app/page.html"));
  } finally {
    await sandbox.dispose();
  }
  console.log("SANDBOX_UNIT_OK", remote.baseSha.slice(0, 12));
}
