import assert from "node:assert/strict";
import { contractFromExistingSuite, contractHash, draftContract } from "../../src/lib/contract";

export async function runContractUnit(): Promise<void> {
  const drafted = draftContract("garden", "Change the welcome heading to Welcome to the garden.");
  assert.equal(drafted.steps.length, 3);
  assert.equal(drafted.commands.length, 1);
  assert.equal(drafted.startCommand, "pnpm start");
  const existing = contractFromExistingSuite({ summary: "Own checks", steps: [{ id: "one", page: "/", action: "Open", expect: "Welcome", picture: true }], commands: [], startCommand: "node server.js" });
  assert.equal(existing.startCommand, "node server.js");
  const first = contractHash(drafted);
  const second = contractHash({ ...drafted, startCommand: "pnpm dev" });
  assert.notEqual(first, second);
  console.log("CONTRACT_UNIT_OK", first.slice(0, 12));
}
