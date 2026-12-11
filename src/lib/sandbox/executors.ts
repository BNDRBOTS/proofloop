import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import type { CommandExecutor, CommandResult, ExecOptions, SpawnedProcess, SpawnOptions } from "./types";

function childEnv(env: Record<string, string>): NodeJS.ProcessEnv {
  return { ...env, NODE_ENV: process.env.NODE_ENV ?? "development" };
}

function stopChild(child: ChildProcess): Promise<void> {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve();
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    child.once("exit", finish);
    child.kill("SIGTERM");
    setTimeout(() => { if (!done) { child.kill("SIGKILL"); finish(); } }, 2000).unref();
  });
}

export class LocalExecutor implements CommandExecutor {
  exec(args: string[], options: ExecOptions): Promise<CommandResult> {
    return new Promise((resolve, reject) => {
      const child = spawn(args[0], args.slice(1), {
        cwd: options.cwd,
        env: childEnv(options.env),
        stdio: ["ignore", "pipe", "pipe"],
      }) as unknown as ChildProcess;
      let stdout = "";
      let stderr = "";
      child.stdout?.on("data", (chunk: Buffer) => { stdout += chunk.toString("utf8"); });
      child.stderr?.on("data", (chunk: Buffer) => { stderr += chunk.toString("utf8"); });
      const timer = options.timeoutMs ? setTimeout(() => { child.kill("SIGKILL"); }, options.timeoutMs) : null;
      child.on("error", (error: Error) => { if (timer) clearTimeout(timer); reject(error); });
      child.on("close", (code: number | null, signal: NodeJS.Signals | null) => {
        if (timer) clearTimeout(timer);
        const redact = options.redact ?? ((text: string) => text);
        resolve({ stdout: redact(stdout), stderr: redact(stderr), exitCode: signal === "SIGKILL" ? 124 : (code ?? 1) });
      });
    });
  }

  spawn(args: string[], options: SpawnOptions): SpawnedProcess {
    const child = spawn(args[0], args.slice(1), {
      cwd: options.cwd,
      env: childEnv(options.env),
      stdio: ["ignore", "pipe", "pipe"],
    }) as unknown as ChildProcess;
    child.stdout?.resume();
    child.stderr?.resume();
    return { child, stop: () => stopChild(child) };
  }

  async dispose(): Promise<void> {}
}

export class DockerExecutor implements CommandExecutor {
  private constructor(private readonly containerName: string) {}

  static create(containerName: string, workspacePath: string, image: string): DockerExecutor {
    const result = spawnSync("docker", [
      "run", "-d", "--name", containerName,
      "--network", "host",
      "--user", "10001:10001",
      "--memory", "1g", "--cpus", "1", "--pids-limit", "256",
      "--volume", `${workspacePath}:/workspace`,
      "--workdir", "/workspace",
      image, "sleep", "infinity",
    ], { encoding: "utf8" });
    if (result.error || result.status !== 0) {
      throw new Error(`Docker sandbox could not start: ${result.stderr || result.error?.message || "unknown reason"}`);
    }
    return new DockerExecutor(containerName);
  }

  private dockerArgs(args: string[], env: Record<string, string>): string[] {
    const envArgs = Object.entries(env).flatMap(([key, value]) => ["-e", `${key}=${value}`]);
    return ["exec", "-i", "--user", "10001:10001", "--workdir", "/workspace", ...envArgs, this.containerName, ...args];
  }

  exec(args: string[], options: ExecOptions): Promise<CommandResult> {
    const dockerArgs = ["docker", ...this.dockerArgs(args, options.env)];
    return new LocalExecutor().exec(dockerArgs, { ...options, cwd: process.cwd() });
  }

  spawn(args: string[], options: SpawnOptions): SpawnedProcess {
    const dockerArgs = ["docker", ...this.dockerArgs(args, options.env)];
    return new LocalExecutor().spawn(dockerArgs, { ...options, cwd: process.cwd() });
  }

  async dispose(): Promise<void> {
    const result = spawnSync("docker", ["rm", "-f", this.containerName], { encoding: "utf8" });
    if (result.error || result.status !== 0) throw new Error(`Docker sandbox could not be removed: ${result.stderr || result.error?.message || "unknown reason"}`);
  }
}
