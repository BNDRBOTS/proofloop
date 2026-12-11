import { spawn, type ChildProcess } from "node:child_process";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { modelPath } from "./ensure-model";

export type ModelService = { url: string; stop: () => void };

export async function startModelService(port = 4491): Promise<ModelService> {
  const child: ChildProcess = spawn(process.execPath, ["verify/harness/model-server.mjs"], {
    cwd: process.cwd(),
    env: { ...process.env, MODEL_PORT: String(port), MODEL_PATH: modelPath() },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout?.on("data", (chunk) => { output += chunk.toString(); });
  child.stderr?.on("data", (chunk) => { output += chunk.toString(); });
  for (let i = 0; i < 120; i += 1) {
    if (output.includes("MODEL_SERVER_READY")) return { url: `http://127.0.0.1:${port}`, stop: () => child.kill("SIGTERM") };
    if (child.exitCode !== null) throw new Error(`MODEL_SERVICE_STOPPED ${output}`);
    await sleep(500);
  }
  child.kill("SIGTERM");
  throw new Error(`MODEL_SERVICE_TIMEOUT ${output}`);
}
