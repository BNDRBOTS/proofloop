import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { workspaceVersion } from "../src/lib/final-sha";

const RECORD_RELATIVE_PATH = ".scratch/final-sha-verification.json";
const SHA_PATTERN = /^[0-9a-f]{40}$/;

type FinalShaRecord = {
  sha: string;
  treeSha: string;
  command: string;
  exit: number;
  signature: string;
};

type UnsignedRecord = Omit<FinalShaRecord, "signature">;

function masterKey(): string {
  const key = process.env.PROOFLOOP_MASTER_KEY;
  if (!key) throw new Error("The server master key is required for a signed saved-version record.");
  return key;
}

function signatureFor(record: UnsignedRecord): string {
  return createHmac("sha256", masterKey())
    .update(JSON.stringify({ sha: record.sha, treeSha: record.treeSha, command: record.command, exit: record.exit }))
    .digest("hex");
}

function treeSha(cwd: string): string {
  return execFileSync("git", ["rev-parse", "HEAD^{tree}"], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function recordPath(cwd: string): string {
  return resolve(cwd, RECORD_RELATIVE_PATH);
}

/** Write the signed record produced by the real verification command. Ignored files do not dirty the workspace. */
export function recordFinalShaVerification(options: { cwd?: string; command?: string; exit?: number; sha?: string } = {}): FinalShaRecord {
  const cwd = options.cwd ?? process.cwd();
  const version = workspaceVersion(cwd);
  assert.equal(version.clean, true, "The workspace has unsaved changes; evidence cannot name a final saved version.");
  const unsigned: UnsignedRecord = {
    sha: options.sha ?? version.sha,
    treeSha: treeSha(cwd),
    command: options.command ?? "pnpm verify",
    exit: options.exit ?? 0,
  };
  assert.match(unsigned.sha, SHA_PATTERN);
  const record: FinalShaRecord = { ...unsigned, signature: signatureFor(unsigned) };
  const target = recordPath(cwd);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, JSON.stringify(record, null, 2));
  console.log("FINAL_SHA_RECORD_OK", record.sha.slice(0, 12), record.treeSha.slice(0, 12));
  return record;
}

/** Evidence is valid only for a clean workspace at the exact saved version the verification command proved. */
export function assertFinalSha(options: { cwd?: string; expectedSha?: string } = {}): void {
  const cwd = options.cwd ?? process.cwd();
  const version = workspaceVersion(cwd);
  assert.equal(version.clean, true, "The workspace has unsaved changes; evidence cannot name a final saved version.");
  const record = JSON.parse(readFileSync(recordPath(cwd), "utf8")) as FinalShaRecord;
  assert.equal(record.exit, 0);
  assert.match(record.sha, SHA_PATTERN);
  assert.match(record.treeSha, /^[0-9a-f]{40}$/);
  assert.equal(record.signature, signatureFor(record), "The saved-version record is not signed by this server.");
  assert.equal(record.treeSha, treeSha(cwd), "The saved files changed after verification named a different final saved version.");
  const expectedSha = options.expectedSha ?? process.env.GITHUB_SHA ?? process.env.PROOFLOOP_EXPECTED_SHA ?? record.sha;
  assert.match(expectedSha, SHA_PATTERN, "The expected final saved version is unreadable.");
  assert.equal(version.sha, record.sha, "The verification record does not name the final saved version.");
  assert.equal(version.sha, expectedSha, "The expected final saved version does not match this saved version.");
  console.log("FINAL_SHA_OK", expectedSha.slice(0, 12), version.sha.slice(0, 12));
}
