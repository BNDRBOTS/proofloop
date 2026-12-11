import { eq, and } from "drizzle-orm";
import { db } from "./db/client";
import { projects, verificationContracts } from "./db/schema";
import { newId, sha256 } from "./crypto";
import { InternalError } from "./errors";

export type ContractStep = {
  id: string;
  page: string;
  action: string;
  expect: string;
  picture: boolean;
};

export type VerificationContract = {
  summary: string;
  steps: ContractStep[];
  commands: string[];
  startCommand: string;
};

export function contractHash(contract: VerificationContract): string {
  return sha256(JSON.stringify({ summary: contract.summary, steps: contract.steps, commands: contract.commands, startCommand: contract.startCommand }));
}

/** A plain-English set of checks offered before any change is made. */
export function draftContract(projectName: string, requestText: string): VerificationContract {
  const words = requestText.replace(/[^\w\s]/g, " ").trim().split(/\s+/).filter((word) => word.length > 3).slice(0, 6).join(" ");
  return {
    summary: `I will open ${projectName}, look for ${words || "what you asked for"}, take pictures, and keep the notes and pages I opened.`,
    steps: [
      { id: "open", page: "/", action: "Open the first page", expect: "The page opens and shows the main heading", picture: true },
      { id: "look", page: "/", action: "Look for what you asked for", expect: words || "The words you asked for", picture: true },
      { id: "click", page: "/", action: "Use the main button", expect: "The page answers without an error", picture: true },
    ],
    commands: ["pnpm verify:unit"],
    startCommand: "pnpm start",
  };
}

export function contractFromExistingSuite(raw: unknown): VerificationContract {
  if (raw && typeof raw === "object" && "summary" in raw && "steps" in raw && Array.isArray((raw as { steps: unknown }).steps)) {
    const value = raw as { summary?: unknown; steps?: unknown[]; commands?: unknown; startCommand?: unknown };
    const steps = Array.isArray(value.steps) ? value.steps : [];
    return {
      summary: typeof value.summary === "string" ? value.summary : "The project's own checks",
      steps: steps.filter((step): step is ContractStep => Boolean(step && typeof step === "object" && "expect" in (step as object))),
      commands: Array.isArray(value.commands) ? value.commands.filter((item): item is string => typeof item === "string") : [],
      startCommand: typeof value.startCommand === "string" ? value.startCommand : "pnpm start",
    };
  }
  return {
    summary: "The project's own checks",
    steps: [{ id: "existing", page: "/", action: "Open the first page", expect: "The page opens", picture: true }],
    commands: [],
    startCommand: "pnpm start",
  };
}

export async function proposeContract(projectId: string, requestText: string): Promise<string> {
  const projectRows = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  const project = projectRows[0];
  if (!project) throw new InternalError("That project is not here.");
  if (project.contractStatus !== "NONE" && project.contractStatus !== "PROPOSED") {
    throw new InternalError("The checks for this project are already agreed.");
  }
  const contract = draftContract(project.githubName, requestText);
  const id = newId("vc");
  const existing = await db.select().from(verificationContracts).where(eq(verificationContracts.projectId, projectId));
  const version = existing.length + 1;
  await db.transaction(async (tx) => {
    await tx.update(verificationContracts).set({ status: "RETIRED" }).where(and(eq(verificationContracts.projectId, projectId), eq(verificationContracts.status, "PROPOSED")));
    await tx.insert(verificationContracts).values({
      id, projectId, version, summary: contract.summary, steps: contract.steps,
      commands: contract.commands, startCommand: contract.startCommand, contractHash: contractHash(contract), status: "PROPOSED",
    });
    await tx.update(projects).set({ contractStatus: "PROPOSED" }).where(eq(projects.id, projectId));
  });
  return id;
}

export async function agreeToContract(projectId: string, contractId: string, userId: string): Promise<void> {
  const contractRows = await db.select().from(verificationContracts).where(and(eq(verificationContracts.id, contractId), eq(verificationContracts.projectId, projectId))).limit(1);
  const contract = contractRows[0];
  if (!contract || contract.status !== "PROPOSED") throw new InternalError("These checks are not waiting for your say-so.");
  await db.transaction(async (tx) => {
    await tx.update(verificationContracts).set({ status: "AGREED", agreedAt: new Date(), agreedBy: userId }).where(eq(verificationContracts.id, contractId));
    await tx.update(projects).set({ contractStatus: "AGREED" }).where(eq(projects.id, projectId));
  });
}

export async function recordExistingSuite(projectId: string, raw: unknown): Promise<string> {
  const contract = contractFromExistingSuite(raw);
  const id = newId("vc");
  await db.transaction(async (tx) => {
    await tx.update(verificationContracts).set({ status: "RETIRED" }).where(eq(verificationContracts.projectId, projectId));
    await tx.insert(verificationContracts).values({
      id, projectId, version: 1, summary: contract.summary, steps: contract.steps,
      commands: contract.commands, startCommand: contract.startCommand, contractHash: contractHash(contract), status: "EXISTING", agreedAt: new Date(),
    });
    await tx.update(projects).set({ contractStatus: "EXISTING" }).where(eq(projects.id, projectId));
  });
  return id;
}

export async function activeContract(projectId: string): Promise<{ id: string; hash: string; contract: VerificationContract } | null> {
  const rows = await db.select().from(verificationContracts).where(and(eq(verificationContracts.projectId, projectId), eq(verificationContracts.status, "AGREED"))).limit(1);
  const existing = await db.select().from(verificationContracts).where(and(eq(verificationContracts.projectId, projectId), eq(verificationContracts.status, "EXISTING"))).limit(1);
  const row = rows[0] ?? existing[0];
  if (!row) return null;
  return {
    id: row.id,
    hash: row.contractHash,
    contract: { summary: row.summary, steps: row.steps as ContractStep[], commands: row.commands as string[], startCommand: row.startCommand },
  };
}
