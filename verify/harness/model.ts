import { spawn, type ChildProcess } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { modelPath } from "./ensure-model";

export type ModelService = { url: string; stop: () => void; ensureHealthy: () => Promise<void> };

function signalGroup(child: ChildProcess, signal: NodeJS.Signals): void {
  if (child.pid && process.platform !== "win32") {
    try { process.kill(-child.pid, signal); return; } catch { /* fall through */ }
  }
  child.kill(signal);
}

export async function startModelService(port = 4491): Promise<ModelService> {
  const url = `http://127.0.0.1:${port}`;
  let child: ChildProcess | null = null;
  let output = "";
  let stopped = false;

  async function start(): Promise<void> {
    output = "";
    const spawned = spawn(process.execPath, ["verify/harness/model-server.mjs"], {
      cwd: process.cwd(),
      env: { ...process.env, MODEL_PORT: String(port), MODEL_PATH: modelPath() },
      stdio: ["ignore", "pipe", "pipe"],
      detached: process.platform !== "win32",
    });
    child = spawned;
    spawned.stdout?.on("data", (chunk) => { output += chunk.toString(); });
    spawned.stderr?.on("data", (chunk) => { output += chunk.toString(); });
    spawned.on("exit", (code, signal) => {
      if (!stopped) console.error("MODEL_SERVICE_EXIT", code, signal, output.slice(-1000));
    });
    for (let i = 0; i < 120; i += 1) {
      if (output.includes("MODEL_SERVER_READY")) return;
      if (spawned.exitCode !== null) throw new Error(`MODEL_SERVICE_STOPPED ${output}`);
      await sleep(500);
    }
    signalGroup(spawned, "SIGTERM");
    throw new Error(`MODEL_SERVICE_TIMEOUT ${output}`);
  }

  function terminate(): void {
    if (child && child.exitCode === null && child.signalCode === null) signalGroup(child, "SIGTERM");
  }

  await start();
  return {
    url,
    stop: () => {
      stopped = true;
      terminate();
    },
    ensureHealthy: async () => {
      if (stopped) throw new Error("MODEL_SERVICE_STOPPED");
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          const response = await fetch(`${url}/health`, { signal: AbortSignal.timeout(1500) });
          if (response.ok) return;
        } catch { /* restart below */ }
        terminate();
        await sleep(300);
        await start();
      }
      throw new Error(`MODEL_SERVICE_UNHEALTHY ${output.slice(-1000)}`);
    },
  };
}
