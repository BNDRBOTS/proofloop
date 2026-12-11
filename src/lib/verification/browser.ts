import { existsSync } from "node:fs";
import { join } from "node:path";
import chromiumPackage, { inflate } from "@sparticuz/chromium";
import { chromium, type Browser } from "playwright-core";

/** Launch a real Chromium binary with real Playwright. */
export async function launchRealBrowser(): Promise<Browser> {
  const configured = process.env.PROOFLOOP_CHROMIUM_PATH;
  const libPath = "/tmp/al2023/lib";
  if (!configured && !existsSync(libPath)) {
    await inflate(join(process.cwd(), "node_modules/@sparticuz/chromium/bin/al2023.tar.br"));
  }
  if (!configured) {
    process.env.LD_LIBRARY_PATH = [libPath, "/tmp/al2023/usr/lib64", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
  }
  const executablePath = configured ?? (await chromiumPackage.executablePath());
  const env = Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  return chromium.launch({
    executablePath,
    headless: true,
    args: [...chromiumPackage.args, "--no-sandbox"],
    env,
  });
}
