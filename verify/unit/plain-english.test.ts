import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { copy, forbiddenWords, buttonVerbs } from "../../src/lib/copy";

function stringsIn(value: unknown, found: string[] = []): string[] {
  if (typeof value === "string") found.push(value);
  else if (Array.isArray(value)) value.forEach((item) => stringsIn(item, found));
  else if (value && typeof value === "object") Object.values(value).forEach((item) => stringsIn(item, found));
  return found;
}
function filesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...filesUnder(full));
    else if (entry.endsWith(".tsx")) out.push(full);
  }
  return out;
}

export async function runPlainEnglishUnit(): Promise<void> {
  const banned = new RegExp(`\\b(${forbiddenWords.map((word) => word.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\$&")).join("|")})\\b`, "i");
  const copyStrings = stringsIn(copy);
  assert.equal(copyStrings.filter((text) => banned.test(text)).length, 0);
  assert.equal(Object.values(copy.buttons).filter((label) => !buttonVerbs.some((verb) => label.startsWith(verb))).length, 0);
  const pages = [...filesUnder("src/app"), ...filesUnder("src/components")];
  assert.equal(pages.filter((file) => banned.test(readFileSync(file, "utf8"))).length, 0);
  console.log("PLAIN_ENGLISH_UNIT_OK", `copy ${copyStrings.length}`, `pages ${pages.length}`);
}
