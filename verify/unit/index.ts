import { runPlainEnglishUnit } from "./plain-english.test";
import { runRiskUnit } from "./risk.test";
import { runFinalShaUnit } from "./final-sha.test";
import { runContractUnit } from "./contract.test";
import { runEvidenceUnit } from "./evidence.test";
import { runAgentUnit } from "./agent.test";
import { runSandboxUnit } from "./sandbox.test";
import { runDatabaseUnit } from "./database.test";

export async function runUnitTests(): Promise<void> {
  await runPlainEnglishUnit();
  await runRiskUnit();
  await runFinalShaUnit();
  await runContractUnit();
  await runEvidenceUnit();
  await runAgentUnit();
  await runSandboxUnit();
  await runDatabaseUnit();
  console.log("UNIT_TESTS_OK");
}
