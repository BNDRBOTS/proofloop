import { runTortureSuite } from "./run";

runTortureSuite().catch((error) => {
  console.error("TORTURE_RUNNER_FAILED", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
