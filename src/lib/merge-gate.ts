import { eq } from "drizzle-orm";
import { db } from "./db/client";
import { changes, decisions, projects, shipments, verificationContracts, verificationRuns } from "./db/schema";
import { newId } from "./crypto";
import { InternalError } from "./errors";

export type GateResult = { allowed: boolean; reason: string; riskLevel: string | null };

/** Plain-English explanation of the mechanical gate; the database trigger is the authority. */
export async function explainGate(changeId: string, runId: string): Promise<GateResult> {
  const changeRows = await db.select().from(changes).where(eq(changes.id, changeId)).limit(1);
  const change = changeRows[0];
  if (!change) return { allowed: false, reason: "I could not find that change. Nothing was lost. Go back and try again.", riskLevel: null };
  if (!change.finalSha) return { allowed: false, reason: "I have not saved the changed version yet. Nothing was lost. Try again in a moment.", riskLevel: change.riskLevel };
  const runRows = await db.select().from(verificationRuns).where(eq(verificationRuns.id, runId)).limit(1);
  const run = runRows[0];
  if (!run || run.changeId !== changeId || run.sha !== change.finalSha || run.purpose !== "CHANGE" || run.status !== "PASSED" || run.voidedAt !== null) {
    return { allowed: false, reason: "This version does not have a passing check. Nothing was shipped. Look at the proof and try again.", riskLevel: change.riskLevel };
  }
  const projectRows = await db.select().from(projects).where(eq(projects.id, change.projectId)).limit(1);
  const project = projectRows[0];
  if (!project) return { allowed: false, reason: "I could not find that project. Nothing was lost. Go back and try again.", riskLevel: change.riskLevel };
  const contractRows = await db.select().from(verificationContracts).where(eq(verificationContracts.id, run.contractId ?? "")).limit(1);
  const contract = contractRows[0];
  if (!contract || !["AGREED", "EXISTING"].includes(contract.status) || contract.contractHash !== run.contractHash) {
    return { allowed: false, reason: "The checks I used are not the checks we agreed on. Nothing was shipped. Look at the checks and try again.", riskLevel: change.riskLevel };
  }
  if (change.riskLevel === "HIGH_RISK") {
    return { allowed: false, reason: "This delicate change needs your one-click say-so before it can ship.", riskLevel: change.riskLevel };
  }
  if (change.riskLevel !== "ROUTINE") {
    return { allowed: false, reason: "I have not decided how delicate this change is yet. Nothing was shipped. Try again in a moment.", riskLevel: change.riskLevel };
  }
  return { allowed: true, reason: "Everything passed. I am shipping this now.", riskLevel: change.riskLevel };
}

/** Record a routine shipment. The database refuses it without a passing check of the exact final version. */
export async function recordRoutineShipment(changeId: string, runId: string, mergeSha: string): Promise<string> {
  const gate = await explainGate(changeId, runId);
  if (!gate.allowed || gate.riskLevel !== "ROUTINE") throw new InternalError(gate.reason);
  const changeRows = await db.select().from(changes).where(eq(changes.id, changeId)).limit(1);
  const change = changeRows[0];
  if (!change?.finalSha) throw new InternalError("The final saved version is missing.");
  const id = newId("shp");
  await db.insert(shipments).values({ id, changeId, sha: change.finalSha, verificationRunId: runId, decisionId: null, mergeSha });
  return id;
}

/** Record a delicate shipment only after the owner's one-click decision for this exact version. */
export async function recordHighRiskShipment(changeId: string, runId: string, decisionId: string, mergeSha: string): Promise<string> {
  const changeRows = await db.select().from(changes).where(eq(changes.id, changeId)).limit(1);
  const change = changeRows[0];
  if (!change?.finalSha) throw new InternalError("The final saved version is missing.");
  if (change.riskLevel !== "HIGH_RISK") throw new InternalError("Only a delicate change can use a one-click decision.");
  const decisionRows = await db.select().from(decisions).where(eq(decisions.id, decisionId)).limit(1);
  const decision = decisionRows[0];
  if (!decision || decision.changeId !== changeId || decision.sha !== change.finalSha || decision.choice !== "SHIP") {
    throw new InternalError("The one-click decision does not match this exact version.");
  }
  const id = newId("shp");
  await db.insert(shipments).values({ id, changeId, sha: change.finalSha, verificationRunId: runId, decisionId, mergeSha });
  return id;
}
