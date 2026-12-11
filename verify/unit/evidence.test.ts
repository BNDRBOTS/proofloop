import assert from "node:assert/strict";
import { canonicalManifest, manifestHash } from "../../src/lib/evidence";

export async function runEvidenceUnit(): Promise<void> {
  const artifacts = [
    { kind: "NOTE" as const, name: "what-I-saw.txt", sha256: "bbb" },
    { kind: "SCREENSHOT" as const, name: "open.png", sha256: "aaa" },
    { kind: "MANIFEST" as const, name: "manifest.txt", sha256: "ccc" },
  ];
  const text = canonicalManifest(artifacts);
  assert.equal(text.includes("MANIFEST"), false);
  assert.equal(text.split("\n")[0].startsWith("SCREENSHOT"), true);
  assert.equal(manifestHash(artifacts), manifestHash([...artifacts].reverse()));
  console.log("EVIDENCE_UNIT_OK", manifestHash(artifacts).slice(0, 12));
}
