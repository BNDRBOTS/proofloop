import assert from "node:assert/strict";
import { activeContract, agreeToContract, proposeContract } from "../../src/lib/contract";
import { pool } from "../../src/lib/db/client";
import { insertProjectWithContract } from "../harness/fixture";
import { gardenContract, makeGardenRemote } from "../harness/garden";

export async function runContractFlow(): Promise<void> {
  const remote = makeGardenRemote("contract-flow");
  const project = await insertProjectWithContract({ name: "contract-flow", gitUrl: remote.bare, contract: gardenContract(), modelUrl: process.env.PROOFLOOP_VERIFY_MODEL_URL ?? "", status: "NONE" });
  assert.equal(await activeContract(project.projectId), null);
  const contractId = await proposeContract(project.projectId, "Change the welcome heading.");
  const proposed = await pool.query<{ status: string }>("SELECT contract_status AS status FROM projects WHERE id = $1", [project.projectId]);
  assert.equal(proposed.rows[0].status, "PROPOSED");
  await agreeToContract(project.projectId, contractId, project.userId);
  const agreed = await activeContract(project.projectId);
  assert.ok(agreed);
  assert.equal(agreed.hash.length, 64);
  console.log("CONTRACT_FLOW_OK", agreed.hash.slice(0, 12));
}
