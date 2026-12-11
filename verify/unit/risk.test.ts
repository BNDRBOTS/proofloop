import assert from "node:assert/strict";
import { RISK_RULES, classifyDiff } from "../../src/lib/risk";

export async function runRiskUnit(): Promise<void> {
  assert.equal(RISK_RULES.length, 6);
  assert.equal(classifyDiff("diff --git a/app/page.html b/app/page.html\n+one line\n").level, "ROUTINE");
  assert.equal(classifyDiff("diff --git a/src/auth.ts b/src/auth.ts\n+one line\n").level, "HIGH_RISK");
  assert.equal(classifyDiff("diff --git a/app/page.html b/app/page.html\n+one line\n", ["payments"]).level, "HIGH_RISK");
  assert.equal(classifyDiff("diff --git a/people.sql b/people.sql\n+delete from users;\n").level, "HIGH_RISK");
  assert.equal(classifyDiff("diff --git a/app/old.html b/app/old.html\ndeleted file mode 100644\n--- a/app/old.html\n+++ /dev/null\n").level, "HIGH_RISK");
  const manyFiles = Array.from({ length: 11 }, (_, i) => `diff --git a/f${i}.txt b/f${i}.txt\n+line\n`).join("");
  assert.equal(classifyDiff(manyFiles).level, "HIGH_RISK");
  const manyLines = "diff --git a/big.txt b/big.txt\n" + Array.from({ length: 401 }, () => "+line\n").join("");
  assert.equal(classifyDiff(manyLines).level, "HIGH_RISK");
  console.log("RISK_UNIT_OK", `rules ${RISK_RULES.length}`);
}
