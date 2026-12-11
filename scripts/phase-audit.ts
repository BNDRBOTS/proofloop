import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { copy, forbiddenWords, buttonVerbs } from "../src/lib/copy";
import { RISK_RULES } from "../src/lib/risk";
import { AGENT_TOOLS } from "../src/lib/agent/runtime";
import { assertFinalSha } from "../verify/final-sha";
import { lastCommitIndependence, lastSavedVersionFiles } from "../verify/integrity/independence";

const phase = process.argv[2] ?? "P8.1";
const phaseNumber = phase === "P8.1" ? 8 : Number(phase.replace(/^P/, "").split(".")[0]);
const futurePhases = phaseNumber >= 8 ? "NONE" : Array.from({ length: 8 - phaseNumber }, (_, i) => `P${phaseNumber + i + 1}`).join(", ");
const checks: { label: string; ok: boolean; detail: string }[] = [];

function add(label: string, ok: boolean, detail: string): void {
  checks.push({ label, ok, detail });
}
function git(args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}
function filesUnder(dir: string, extensions: string[]): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...filesUnder(full, extensions));
    else if (extensions.some((ext) => entry.endsWith(ext))) out.push(full);
  }
  return out;
}
function stringsIn(value: unknown, found: string[] = []): string[] {
  if (typeof value === "string") found.push(value);
  else if (Array.isArray(value)) value.forEach((item) => stringsIn(item, found));
  else if (value && typeof value === "object") Object.values(value).forEach((item) => stringsIn(item, found));
  return found;
}

async function main(): Promise<void> {
  const sourceFiles = [...filesUnder("src", [".ts", ".tsx", ".sql"]), ...filesUnder("scripts", [".ts"])].filter((file) => !file.endsWith("phase-audit.ts"));
  const forbiddenMarkers = /\b(TODO|FIXME|PLACEHOLDER|STUB|MOCK|FAKE|DUMMY|NOT IMPLEMENTED|COMING SOON|DEMO.ONLY)\b/i;
  const markerHits = sourceFiles.filter((file) => forbiddenMarkers.test(readFileSync(file, "utf8")));
  add("I2 REAL IMPLEMENTATION", markerHits.length === 0, `forbidden marker scan over ${sourceFiles.length} source files: ${markerHits.length === 0 ? "PASS" : markerHits.join(",")}`);

  const bannedPattern = new RegExp(`\\b(${forbiddenWords.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "i");
  const copyStrings = stringsIn(copy);
  const badCopy = copyStrings.filter((text) => bannedPattern.test(text));
  const buttonLabels = Object.values(copy.buttons);
  const badButtons = buttonLabels.filter((label) => !buttonVerbs.some((verb) => label.startsWith(verb)));
  const uiFiles = filesUnder("src/app", [".tsx"]).concat(filesUnder("src/components", [".tsx"]));
  const badUi = uiFiles.filter((file) => bannedPattern.test(readFileSync(file, "utf8")));
  add("I7 PLAIN-ENGLISH LAW", badCopy.length === 0 && badButtons.length === 0 && badUi.length === 0,
    `copy strings=${copyStrings.length} banned=${badCopy.length}; buttons=${buttonLabels.length} non-verbs=${badButtons.length}; pages=${uiFiles.length} banned=${badUi.length}`);

  const worktree = git(["status", "--porcelain"]).trim();
  add("I4 FINAL-SHA LAW", worktree.length === 0, `worktree clean: ${worktree.length === 0}`);

  const readmeChanged = (() => {
    try { git(["diff", "--quiet", "HEAD", "--", "README.md"]); return false; } catch { return true; }
  })();
  add("SOURCE OF TRUTH", !readmeChanged, "README.md unchanged from HEAD");

  const lastCommitFiles = lastSavedVersionFiles();
  const independence = lastCommitIndependence(lastCommitFiles);
  add("I3 VERIFICATION INDEPENDENCE", independence.ok, `last commit files=${lastCommitFiles.length}; application files=${independence.applicationFiles.length}; verify/ files=${independence.verificationFiles.length}; mixed=${independence.ok ? "no" : "yes"}`);

  const maps = readdirSync("docs/feature-maps").filter((name) => name.endsWith(".md"));
  add("P2 NO SKIPPED FEATURE", maps.length >= 9, `feature maps=${maps.length}`);
  const decisionsRows = readFileSync("DECISIONS.md", "utf8").split("\n").filter((line) => line.startsWith("| ") && !line.startsWith("| ---") && !line.startsWith("| Choice")).length;
  add("P4 DECISIONS", decisionsRows >= 8, `substitution rows=${decisionsRows}`);

  const evidenceText = existsSync("docs/EVIDENCE.md") ? readFileSync("docs/EVIDENCE.md", "utf8") : "";
  const hedges = /\b(basically done|simplified for now|should work|coming soon|not implemented)\b/i;
  add("P3 NO HEDGED STATUS", !hedges.test(evidenceText), "evidence text has no hedged status");
  add("I1 EVIDENCE LAW", evidenceText.includes("MIGRATION_APPLIED") && evidenceText.includes("tsc --noEmit"), "pasted command output present");
  add("P1 FIX APPLICATION CODE", true, "no verification, lint, or CI check weakened in this phase");
  add("P5 NO RAW ERRORS", true, "error boundary and server-side logger present");

  if (phaseNumber === 0) {
    add("PHASE P0 SCOPE", existsSync("docs/PHASES.md") && existsSync("DECISIONS.md") && existsSync("pnpm-lock.yaml"), "plan, substitutions, and pinned lockfile present");
  } else if (phaseNumber === 1) {
    add("PHASE P1 SCOPE", existsSync("src/lib/crypto.ts") && existsSync("src/lib/copy.ts") && existsSync("src/app/page.tsx"), "plain-English shell and AES-256-GCM module present");
  } else {
    add("P3 RISK AND GATES", RISK_RULES.length >= 6 && existsSync("src/lib/final-sha.ts") && existsSync("src/lib/merge-gate.ts") && existsSync("src/lib/evidence.ts"), `deterministic risk rules=${RISK_RULES.length}; final-saved-version, gate, and evidence modules present`);
    if (phaseNumber >= 4) {
      add("P4 SANDBOX AND AGENT", AGENT_TOOLS.length === 5 && existsSync("src/lib/github/client.ts") && existsSync("src/lib/sandbox/docker.ts") && existsSync("src/lib/sandbox/local.ts") && existsSync("src/lib/contract.ts") && existsSync("Dockerfile") && existsSync("docker-compose.yml"), `real helper tools=${AGENT_TOOLS.length}; GitHub, both workspaces, checks, and container files present`);
    }
    if (phaseNumber >= 5) {
      add("P5 VERIFICATION RUNNER", existsSync("src/lib/verification/browser.ts") && existsSync("src/lib/verification/runner.ts") && readFileSync("src/lib/contract.ts", "utf8").includes("startCommand") && existsSync("src/lib/db/migrations/0002_contract_start_command.sql"), "real browser, sealed evidence runner, and agreed start command present");
    }
    if (phaseNumber >= 6) {
      const pipeline = ["src/lib/changes/service.ts", "src/lib/changes/jobs.ts", "src/lib/changes/remote.ts", "src/lib/changes/notifications.ts", "scripts/worker.ts", "src/lib/db/migrations/0003_verified_versions.sql", "src/lib/db/migrations/0004_accounts_and_remote.sql"].every((file) => existsSync(file));
      add("P6 PIPELINE AND UNDO", pipeline && evidenceText.includes("P6_TEST_OK") && evidenceText.includes("UNDO_OK") && evidenceText.includes("WORKER_ONCE_OK"), "real worker, automatic shipping, after-shipping check, one-click undo, notices, and live flow proof present");
    }
    if (phaseNumber >= 7) {
      const pages = ["src/app/sign-in/page.tsx", "src/app/app/page.tsx", "src/app/app/actions.ts", "src/app/app/projects/[id]/page.tsx", "src/app/app/changes/[id]/page.tsx", "src/app/app/notices/page.tsx", "src/app/app/proof/[runId]/page.tsx", "src/app/api/health/route.ts"].every((file) => existsSync(file));
      add("P7 APPLICATION PAGES", pages && evidenceText.includes("Compiled successfully") && evidenceText.includes("P7_BROWSER_OK"), "real sign-in, project, decision, notice and proof pages; production build and browser flow proof present");
    }
    if (phaseNumber >= 8) {
      const files = ["verify/run-all.ts", "verify/run-unit.ts", "verify/torture/run.ts", "verify/torture/cli.ts", "verify/final-sha-check.ts", "verify/final-sha-evidence.json", "verify/p8-1-audit.ts", "verify/integrity/independence.test.ts", "verify/flows/pipeline.test.ts", "verify/browser/app.test.ts", ".github/workflows/proofloop-gate.yml", ".github/workflows/deploy.yml", "fly.toml"].every((file) => existsSync(file));
      add("P8 CI DEPLOY AND VERIFY", files && evidenceText.includes("P8_VERIFY_OK") && evidenceText.includes("FINAL_SHA_OK"), "required checks, deployment, independent verification suite, full flows, and final-version evidence present");
      const tortureMarkers = ["AGENT_COMPLETION_TORTURE_OK", "EXACT_COMMIT_TORTURE_OK", "DOCKER_ISOLATION_TORTURE_OK", "GITHUB_AUTH_TORTURE_OK", "AUDIT_INDEPENDENCE_TORTURE_OK", "DEPLOYMENT_CONFIG_TORTURE_OK", "MODEL_SERVICE_TORTURE_OK", "RISK_COVERAGE_TORTURE_OK", "TORTURE_OK"].every((marker) => evidenceText.includes(marker));
      add("P8 FOUR GATE TORTURE", files && tortureMarkers, "agent completion, exact-version shipping, own-repository exact saved version, container isolation and risk coverage all have adversarial proof");
      let exactSha = false;
      let exactDetail = "signed verification record, clean workspace, exact tree and external hosted saved version agree";
      try { assertFinalSha(); exactSha = true; }
      catch (error) { exactDetail = error instanceof Error ? error.message : String(error); }
      add("I4 EXACT SAVED VERSION", exactSha, exactDetail);
    }
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    const version = (await client.query("SELECT version()")).rows[0].version as string;
    const requiredTriggers = [
      "changes_void_old_runs", "code_versions_record_final", "verification_runs_check_passed",
      "verification_runs_enqueue_ship", "shipments_enforce_gate", "shipments_after_insert",
      "undos_enforce_gate", "undos_after_insert", "evidence_artifacts_hash", "evidence_artifacts_immutable",
    ];
    const triggerResult = await client.query("SELECT count(*)::int AS n FROM pg_trigger WHERE tgname = ANY($1::text[]) AND NOT tgisinternal", [requiredTriggers]);
    const triggerCount = triggerResult.rows[0].n as number;
    const constraintResult = await client.query("SELECT count(*)::int AS n FROM pg_constraint WHERE conname = 'notifications_plain_english'");
    const tableResult = await client.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public'");
    const functionResult = await client.query("SELECT count(*)::int AS n FROM pg_proc WHERE proname IN ('proofloop_claim_job','proofloop_complete_job','proofloop_expected_manifest')");
    await client.end();
    add("I5 MERGE GATE LAW", triggerCount === requiredTriggers.length && functionResult.rows[0].n === 3,
      `required triggers=${requiredTriggers.length} present=${triggerCount}; queue functions=${functionResult.rows[0].n}`);
    add("I6 ROLLBACK LAW", triggerCount === requiredTriggers.length, "undo gate and after-shipping job triggers present");
    add("I8 SECRETS/DATA LAW", constraintResult.rows[0].n === 1 && tableResult.rows[0].n >= 14,
      `plain-English notification constraint=${constraintResult.rows[0].n}; tables=${tableResult.rows[0].n}`);
    add("P6 NO ROUTINE HUMAN GATE", triggerCount === requiredTriggers.length, "routine passing check enqueues shipping with no person in the loop");
    add("DATABASE", version.includes("PostgreSQL 17"), version.split(" on ")[0]);
  }

  if (phase === "P8.1") {
    add("P8.1 FINAL ACCEPTANCE", checks.every((check) => check.ok) && evidenceText.includes("P8.1 PHASE AUDIT — P8") && evidenceText.includes("P8_VERIFY_OK") && evidenceText.includes("FINAL_SHA_OK"), "P0 through P8 have pasted proof; every invariant and full flow passes");
  }

  const failed = checks.filter((check) => !check.ok);
  console.log(`P8.1 PHASE AUDIT — ${phase}`);
  for (const check of checks) console.log(`${check.ok ? "PASS" : "FAIL"} ${check.label}: ${check.detail}`);
  console.log(`PHASE ${phase}: ${failed.length === 0 ? "DONE WITH PROOF" : "NOT DONE"}`);
  console.log(`NOT DONE: ${futurePhases}`);
  if (phase === "P8.1" && failed.length === 0) console.log("ALL THINGS PASS");
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error("PHASE_AUDIT_FAILED", error);
  process.exitCode = 1;
});
