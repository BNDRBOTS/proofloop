import { resolve } from "node:path";

const env = process.env as Record<string, string | undefined>;
env.NODE_ENV = "test";
env.PROOFLOOP_SANDBOX = "local";
env.PROOFLOOP_WORKSPACE_ROOT ??= resolve(process.cwd(), ".proofloop-data/verify/workspaces");
env.GITHUB_API_BASE_URL ??= "https://api.github.com";
env.GITHUB_GIT_BASE_URL ??= "https://github.com";
env.NODE_EXTRA_CA_CERTS ??= "/etc/ssl/certs/ca-certificates.crt";

async function main(): Promise<void> {
  for (const name of ["DATABASE_URL", "PROOFLOOP_MASTER_KEY", "NODE_EXTRA_CA_CERTS"]) {
    if (!env[name]) throw new Error(`${name} is required for the verification suite.`);
  }
  if (!env.GH_TOKEN && !env.GITHUB_TOKEN) throw new Error("A GitHub key is required for the real sign-in flow.");
  const { ensureModel } = await import("./harness/ensure-model");
  const { startModelService } = await import("./harness/model");
  ensureModel();
  try {
    const { runUnitTests } = await import("./unit/index");
    const { runFlowTests } = await import("./flows/index");
    const { runTortureSuite } = await import("./torture/run");
    const { runBrowserTests } = await import("./browser/index");
    const { assertFinalSha, recordFinalShaVerification } = await import("./final-sha");
    await runUnitTests();
    await runTortureSuite();
    const model = await startModelService(Number(env.MODEL_PORT ?? 4491));
    env.PROOFLOOP_VERIFY_MODEL_URL = model.url;
    env.PROOFLOOP_MODEL_BASE_URL = model.url;
    try {
      await model.ensureHealthy();
      await runFlowTests();
      await model.ensureHealthy();
      await runBrowserTests();
      recordFinalShaVerification();
      assertFinalSha();
      console.log("P8_VERIFY_OK");
    } finally {
      model.stop();
    }
  } finally {
    const { closeDatabase } = await import("../src/lib/db/client");
    await closeDatabase();
  }
}

main().catch((error) => {
  console.error("P8_VERIFY_FAILED", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
