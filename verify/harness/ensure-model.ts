import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const expected = "9ee11adf737960ff06123d5c4fba24d12c5b05ba460a7afa88950fbf2b61add0";
const parts = ["slaunt-model-tinyllama-1b-part1@0.1.0", "slaunt-model-tinyllama-1b-part2@0.1.0"];

export function modelPath(): string {
  return resolve(process.cwd(), ".cache/proofloop-model/tinyllama.gguf");
}

export function ensureModel(): string {
  const target = modelPath();
  if (existsSync(target)) {
    const digest = createHash("sha256").update(readFileSync(target)).digest("hex");
    if (digest === expected) {
      console.log("MODEL_READY_EXISTS", digest.slice(0, 12));
      return target;
    }
  }
  const dir = resolve(process.cwd(), ".cache/proofloop-model");
  mkdirSync(dir, { recursive: true });
  const pieces = [];
  for (const part of parts) {
    const packed = execFileSync("npm", ["pack", part, "--pack-destination", dir], {
      cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 8 * 1024 * 1024,
    }).trim().split(/\s+/).filter(Boolean).pop();
    if (!packed) throw new Error(`MODEL_PART_MISSING ${part}`);
    const tarball = resolve(dir, packed);
    const piece = execFileSync("tar", ["-xOf", tarball, "package/model.part"], {
      cwd: dir, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 400 * 1024 * 1024,
    }) as Buffer;
    if (!Buffer.isBuffer(piece) || piece.length === 0) throw new Error(`MODEL_PART_EMPTY ${part}`);
    pieces.push(piece);
    rmSync(tarball, { force: true });
  }
  const bytes = Buffer.concat(pieces);
  const digest = createHash("sha256").update(bytes).digest("hex");
  if (digest !== expected) throw new Error(`MODEL_DIGEST_MISMATCH ${digest}`);
  writeFileSync(target, bytes);
  console.log("MODEL_ASSEMBLED", digest.slice(0, 12));
  return target;
}
