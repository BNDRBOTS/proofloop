import { assertFinalSha } from "./final-sha";

try {
  assertFinalSha();
} catch (error) {
  console.error("FINAL_SHA_FAILED", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
