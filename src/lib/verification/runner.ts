import type { Browser, Page } from "playwright-core";
import { pool } from "../db/client";
import { newId } from "../crypto";
import { contractHash, type ContractStep, type VerificationContract } from "../contract";
import { assertEvidenceMatchesFinalSha, FinalShaError } from "../final-sha";
import { sealPassedRun, recordFailedRun, type EvidenceInput } from "../evidence";
import type { Sandbox, StartedApp } from "../sandbox/types";
import { launchRealBrowser } from "./browser";
import { InternalError } from "../errors";

export type VerificationPurpose = "CHANGE" | "AFTER_SHIPPING" | "UNDO";

export type VerificationInput = {
  changeId: string;
  sha: string;
  purpose: VerificationPurpose;
  contractId: string;
  contract: VerificationContract;
  sandbox: Sandbox;
  port?: number;
};

export type VerificationOutput = {
  runId: string;
  passed: boolean;
  exitCode: number;
  manifestHash?: string;
  failureReason?: string;
  unprovable?: boolean;
};

type ConsoleNote = { type: string; text: string };
type NetworkRecord = { kind: string; method?: string; url: string; status?: number; resourceType?: string };

function plainFailure(error: unknown): string {
  if (error instanceof Error && error.message.startsWith("I could not") || error instanceof Error && error.message.startsWith("The ")) {
    return error.message;
  }
  return "A check did not find what it was looking for. Nothing was shipped. Look at the proof, then decide.";
}

async function performAction(page: Page, action: string): Promise<void> {
  if (/\bbutton\b/i.test(action)) {
    const button = page.getByRole("button").first();
    if (await button.count() === 0) throw new InternalError("I could not find the button I was asked to use.");
    await button.click();
  }
}

async function assertExpectation(page: Page, expect: string, notes: ConsoleNote[]): Promise<string> {
  const body = (await page.locator("body").innerText()).replace(/\s+/g, " ").trim();
  if (/main heading/i.test(expect)) {
    if (await page.locator("h1").count() === 0) throw new InternalError("The page did not show a main heading.");
    return body;
  }
  if (/without an error/i.test(expect)) {
    if (notes.some((note) => note.type === "page error")) throw new InternalError("The page showed an error while I used it.");
    return body;
  }
  const wanted = expect.replace(/[^\w\s]/g, " ").trim().toLowerCase();
  if (wanted.length > 0 && !body.toLowerCase().includes(wanted)) {
    throw new InternalError(`The page did not show the words I was looking for: ${expect}.`);
  }
  return body;
}

/** Run the agreed checks against the exact saved version, with a real browser and real evidence. */
export async function runVerification(input: VerificationInput): Promise<VerificationOutput> {
  const runId = newId("run");
  const hash = contractHash(input.contract);
  await pool.query(
    `INSERT INTO verification_runs (id, change_id, sha, purpose, contract_id, contract_hash, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'PENDING')`,
    [runId, input.changeId, input.sha, input.purpose, input.contractId, hash],
  );

  const screenshots: EvidenceInput[] = [];
  const notes: ConsoleNote[] = [];
  const pagesOpened: string[] = [];
  const network: NetworkRecord[] = [];
  const commandLines: string[] = [];
  let app: StartedApp | null = null;
  let browser: Browser | null = null;
  let exitCode = 1;
  let failureReason = "I could not finish the checks.";
  let unprovable = false;

  try {
    assertEvidenceMatchesFinalSha(input.sha, input.sandbox.workspacePath);
    for (const command of input.contract.commands) {
      const result = await input.sandbox.runCommand(command, { timeoutMs: 120000 });
      commandLines.push(`$ ${command}\n${result.stdout}${result.stderr}\nfinished with ${result.exitCode}`);
      if (result.exitCode !== 0) throw new InternalError(`A command did not finish cleanly: ${command}.`);
    }
    const port = input.port ?? 41000 + Math.floor(Math.random() * 500);
    app = await input.sandbox.startApp(input.contract.startCommand, port);
    browser = await launchRealBrowser();
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on("console", (message) => notes.push({ type: message.type(), text: message.text() }));
    page.on("pageerror", (error) => notes.push({ type: "page error", text: error.message }));
    page.on("request", (request) => network.push({ kind: "request", method: request.method(), url: request.url(), resourceType: request.resourceType() }));
    page.on("response", (response) => network.push({ kind: "response", status: response.status(), url: response.url() }));
    page.on("requestfailed", (request) => network.push({ kind: "failed", url: request.url() }));

    for (const step of input.contract.steps as ContractStep[]) {
      await page.goto(new URL(step.page, app.url).toString(), { waitUntil: "domcontentloaded", timeout: 30000 });
      pagesOpened.push(step.page);
      await performAction(page, step.action);
      const seen = await assertExpectation(page, step.expect, notes);
      notes.push({ type: "what I saw", text: seen.slice(0, 400) });
      if (step.picture) {
        const picture = await page.screenshot({ type: "png", fullPage: true });
        screenshots.push({ kind: "SCREENSHOT", name: `${step.id}.png`, mimeType: "image/png", content: picture });
      }
    }
    if (screenshots.length === 0) throw new InternalError("No pictures were taken during the check.");
    if (network.length === 0) throw new InternalError("No pages opened during the check.");

    const commandOutput = commandLines.join("\n\n") || "ALL_PASS";
    const artifacts: EvidenceInput[] = [
      ...screenshots,
      { kind: "NOTE", name: "what-I-saw.txt", mimeType: "text/plain", content: Buffer.from(notes.map((note) => `${note.type}: ${note.text}`).join("\n"), "utf8") },
      { kind: "LOG", name: "check-output.txt", mimeType: "text/plain", content: Buffer.from(commandOutput, "utf8") },
      { kind: "NETWORK", name: "pages-and-activity.json", mimeType: "application/json", content: Buffer.from(JSON.stringify({ pagesOpened, network }, null, 2), "utf8") },
    ];
    const sealed = await sealPassedRun({
      runId,
      exitCode: 0,
      commandOutput,
      consoleNotes: notes,
      pagesOpened,
      networkActivity: network,
      artifacts,
    });
    exitCode = 0;
    return { runId, passed: true, exitCode: 0, manifestHash: sealed.manifestHash };
  } catch (error) {
    failureReason = plainFailure(error);
    unprovable = error instanceof FinalShaError || /No pictures|No pages|final saved version|could not finish the checks/i.test(error instanceof Error ? error.message : String(error));
    const commandOutput = commandLines.join("\n\n") || `Check finished with ${exitCode}`;
    const artifacts: EvidenceInput[] = [
      ...screenshots,
      { kind: "NOTE", name: "what-I-saw.txt", mimeType: "text/plain", content: Buffer.from(notes.map((note) => `${note.type}: ${note.text}`).join("\n"), "utf8") },
      { kind: "LOG", name: "check-output.txt", mimeType: "text/plain", content: Buffer.from(commandOutput, "utf8") },
      { kind: "NETWORK", name: "pages-and-activity.json", mimeType: "application/json", content: Buffer.from(JSON.stringify({ pagesOpened, network }, null, 2), "utf8") },
    ];
    await recordFailedRun({
      runId, exitCode: 1, commandOutput, consoleNotes: notes, pagesOpened, networkActivity: network,
      failureReason, artifacts,
    });
    return { runId, passed: false, exitCode: 1, failureReason, unprovable };
  } finally {
    if (browser) await browser.close();
    if (app) await app.stop();
  }
}
