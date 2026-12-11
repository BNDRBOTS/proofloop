import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { launchRealBrowser } from "../../src/lib/verification/browser";
import { pool } from "../../src/lib/db/client";
import { copy } from "../../src/lib/copy";
import { GitHubClient } from "../../src/lib/github/client";
import { activeContract } from "../../src/lib/contract";
import { assertNoFailedJobs, drainWorker, insertChangeWithVersion, sealRunFromSource, type FixtureProject } from "../harness/fixture";

const base = process.env.PROOFLOOP_BASE_URL ?? "http://127.0.0.1:3000";
const key = process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN ?? "";

async function healthy(): Promise<boolean> {
  try {
    const response = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(1500) });
    return response.ok;
  } catch {
    return false;
  }
}

async function startAppIfNeeded(): Promise<() => void> {
  if (await healthy()) return () => {};
  const child: ChildProcess = spawn("corepack", ["pnpm", "start"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DATABASE_URL: process.env.DATABASE_URL ?? "",
      PROOFLOOP_MASTER_KEY: process.env.PROOFLOOP_MASTER_KEY ?? "",
      NODE_EXTRA_CA_CERTS: process.env.NODE_EXTRA_CA_CERTS ?? "/etc/ssl/certs/ca-certificates.crt",
      GITHUB_API_BASE_URL: process.env.GITHUB_API_BASE_URL ?? "https://api.github.com",
      GITHUB_GIT_BASE_URL: process.env.GITHUB_GIT_BASE_URL ?? "https://github.com",
      PROOFLOOP_SANDBOX: "local",
      NODE_ENV: "production",
      PORT: "3000",
    },
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  let output = "";
  child.stdout?.on("data", (chunk) => { output += chunk.toString(); });
  child.stderr?.on("data", (chunk) => { output += chunk.toString(); });
  for (let i = 0; i < 120; i += 1) {
    if (await healthy()) return () => {
      if (child.pid) {
        try { process.kill(-child.pid, "SIGTERM"); } catch { child.kill("SIGTERM"); }
      } else child.kill("SIGTERM");
    };
    if (child.exitCode !== null) throw new Error(`APP_SERVER_STOPPED ${output}`);
    await sleep(500);
  }
  if (child.pid) {
    try { process.kill(-child.pid, "SIGTERM"); } catch { child.kill("SIGTERM"); }
  } else child.kill("SIGTERM");
  throw new Error(`APP_SERVER_TIMEOUT ${output}`);
}

async function createRealProofFor(userId: string, projectId: string): Promise<string> {
  const contract = await activeContract(projectId);
  if (!contract) throw new Error("The agreed checks are missing.");
  const project: FixtureProject = { userId, projectId, contractId: contract.id, contractHash: contract.hash };
  const sha = "b".repeat(40);
  const changeId = await insertChangeWithVersion({
    project, sha, requestText: "Show me the pictures from a checked change.",
    status: "NEEDS_DECISION", riskLevel: "HIGH_RISK", attempts: 1,
    decisionKind: "SHIP_OR_STOP", whyText: copy.why.bigChange,
  });
  return sealRunFromSource({ changeId, sha, project });
}

export async function runBrowserAppTest(): Promise<void> {
  if (!key) throw new Error("A GitHub key is needed for the real sign-in flow.");
  const stopServer = await startAppIfNeeded();
  const browser = await launchRealBrowser();
  try {
    const github = await new GitHubClient(key).currentUser();
    await pool.query("TRUNCATE TABLE jobs");
    await pool.query("DELETE FROM users WHERE github_id = $1", [github.id]);
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(`${base}/sign-in`, { waitUntil: "domcontentloaded" });
    await page.getByLabel(copy.labels.githubKey).fill(key);
    await page.getByRole("button", { name: copy.buttons.signIn }).click();
    await page.waitForURL("**/app", { timeout: 60000 });
    await page.getByRole("heading", { name: copy.labels.yourProjects }).waitFor();

    await page.getByLabel(copy.labels.projectOwner).fill("BNDRBOTS");
    await page.getByLabel(copy.labels.projectName).fill("proofloop");
    await page.getByRole("button", { name: copy.buttons.connectProject }).click();
    await page.waitForURL("**/app/projects/**", { timeout: 120000 });
    await page.getByRole("heading", { name: copy.labels.checksWeWillUse }).waitFor();
    const useChecks = page.getByRole("button", { name: copy.buttons.useChecks });
    if (await useChecks.count() > 0) await useChecks.click();
    await page.getByText(copy.labels.checksReady, { exact: true }).first().waitFor({ timeout: 60000 });

    await page.getByLabel(copy.labels.modelName).fill("tinyllama");
    await page.getByLabel(copy.labels.helperAddress).fill(process.env.PROOFLOOP_VERIFY_MODEL_URL ?? "http://127.0.0.1:4491");
    await page.getByLabel(copy.labels.helperKey).fill("browser-helper-key");
    await page.getByRole("button", { name: copy.buttons.saveDetails }).click();
    await page.getByText(copy.labels.helperSaved, { exact: true }).waitFor({ timeout: 60000 });

    const userResult = await pool.query<{ id: string }>("SELECT id FROM users WHERE github_id = $1", [github.id]);
    const projectResult = await pool.query<{ id: string }>(
      "SELECT id FROM projects WHERE owner_user_id = $1 AND github_owner = 'BNDRBOTS' AND github_name = 'proofloop'",
      [userResult.rows[0].id],
    );
    assert.ok(userResult.rows[0] && projectResult.rows[0]);
    const runId = await createRealProofFor(userResult.rows[0].id, projectResult.rows[0].id);
    await drainWorker("browser");
    await page.goto(`${base}/app/proof/${runId}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: copy.proof.title }).waitFor();
    await page.getByText(copy.labels.everythingPassed, { exact: true }).waitFor();
    await page.getByRole("heading", { name: copy.labels.picturesFromTheCheck }).waitFor();
    const pictures = await page.locator("img").count();
    assert.ok(pictures > 0);
    await page.getByRole("heading", { name: copy.labels.whatWeSaw }).waitFor();

    await page.goto(`${base}/app/notices`, { waitUntil: "domcontentloaded" });
    await page.getByText(copy.notice.checksTitle, { exact: true }).waitFor();
    const mark = page.getByRole("button", { name: copy.buttons.markAsRead });
    if (await mark.count() > 0) {
      await mark.first().click();
      await page.waitForURL("**/app/notices", { timeout: 60000 });
    }
    await assertNoFailedJobs();
    console.log("BROWSER_APP_OK", `signed in as ${github.login}`, `pictures ${pictures}`, `proof ${runId.slice(-12)}`);
  } finally {
    await browser.close();
    stopServer();
  }
}
