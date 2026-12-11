import { runContractFlow } from "./contract.test";
import { runPipelineFlow } from "./pipeline.test";
import { runAutoShipFlow } from "./auto-ship.test";
import { runVerificationFlow } from "./verification.test";
import { runUndoFlow } from "./undo.test";
import { runHighRiskFlow } from "./high-risk.test";
import { runFailedCheckFlow } from "./failed-check.test";
import { runUnprovableFlow } from "./unprovable.test";
import { runIndependenceFlow } from "../integrity/independence.test";

export async function runFlowTests(): Promise<void> {
  await runContractFlow();
  await runPipelineFlow();
  await runAutoShipFlow();
  await runVerificationFlow();
  await runUndoFlow();
  await runHighRiskFlow();
  await runFailedCheckFlow();
  await runUnprovableFlow();
  await runIndependenceFlow();
  console.log("FLOW_TESTS_OK");
}
