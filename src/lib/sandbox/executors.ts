import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { rmSync, symlinkSync, unlinkSync } from "node:fs";
import { createServer, connect, type Server, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { CommandExecutor, CommandResult, ExecOptions, SpawnedProcess, SpawnOptions } from "./types";

function childEnv(env: Record<string, string>): NodeJS.ProcessEnv {
  return { ...env, NODE_ENV: process.env.NODE_ENV ?? "development" };
}

function hostEnv(): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (typeof value === "string") result[name] = value;
  }
  result.PATH = process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin";
  result.HOME = process.env.HOME ?? "/tmp";
  result.NODE_ENV = process.env.NODE_ENV ?? "production";
  return result;
}

function signalGroup(child: ChildProcess, signal: NodeJS.Signals): void {
  if (child.pid && process.platform !== "win32") {
    try { process.kill(-child.pid, signal); return; } catch { /* fall through to the child */ }
  }
  child.kill(signal);
}

function stopChild(child: ChildProcess): Promise<void> {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve();
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    child.once("exit", finish);
    signalGroup(child, "SIGTERM");
    setTimeout(() => { if (!done) { signalGroup(child, "SIGKILL"); finish(); } }, 2000).unref();
  });
}

export class LocalExecutor implements CommandExecutor {
  exec(args: string[], options: ExecOptions): Promise<CommandResult> {
    return new Promise((resolve, reject) => {
      const child = spawn(args[0], args.slice(1), {
        cwd: options.cwd,
        env: childEnv(options.env),
        stdio: ["ignore", "pipe", "pipe"],
        detached: process.platform !== "win32",
      }) as unknown as ChildProcess;
      let stdout = "";
      let stderr = "";
      child.stdout?.on("data", (chunk: Buffer) => { stdout += chunk.toString("utf8"); });
      child.stderr?.on("data", (chunk: Buffer) => { stderr += chunk.toString("utf8"); });
      const timer = options.timeoutMs ? setTimeout(() => { signalGroup(child, "SIGKILL"); }, options.timeoutMs) : null;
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
      detached: process.platform !== "win32",
    }) as unknown as ChildProcess;
    child.stdout?.resume();
    child.stderr?.resume();
    return { child, stop: () => stopChild(child) };
  }

  async dispose(): Promise<void> {}
}

const CONTAINER_BRIDGE = `
const net = require("node:net");
const fs = require("node:fs");
const path = require("node:path");
const socket = process.env.PROOFLOOP_BRIDGE_SOCKET;
const port = Number(process.env.PROOFLOOP_BRIDGE_PORT);
fs.mkdirSync(path.dirname(socket), { recursive: true });
fs.rmSync(socket, { force: true });
const server = net.createServer((downstream) => {
  const upstream = net.connect(port, "127.0.0.1");
  downstream.pipe(upstream);
  upstream.pipe(downstream);
  downstream.on("error", () => upstream.destroy());
  upstream.on("error", () => downstream.destroy());
});
server.listen(socket);
process.on("SIGTERM", () => { server.close(); fs.rmSync(socket, { force: true }); process.exit(0); });
`;

export class DockerExecutor implements CommandExecutor {
  private readonly socketLinkPath: string;

  private constructor(
    private readonly containerName: string,
    private readonly workspacePath: string,
  ) {
    const shortName = createHash("sha256").update(workspacePath).digest("hex").slice(0, 12);
    this.socketLinkPath = join(tmpdir(), `pl-${shortName}`);
  }

  private ensureSocketLink(): string {
    try { unlinkSync(this.socketLinkPath); } catch { /* no earlier link exists */ }
    symlinkSync(resolve(this.workspacePath, ".proofloop"), this.socketLinkPath, "dir");
    return this.socketLinkPath;
  }

  static create(containerName: string, workspacePath: string, image: string): DockerExecutor {
    const result = spawnSync("docker", [
      "run", "-d", "--name", containerName,
      "--network", "none",
      "--user", "10001:10001",
      "--cap-drop", "ALL",
      "--security-opt", "no-new-privileges",
      "--memory", "1g", "--cpus", "1", "--pids-limit", "256",
      "--volume", `${workspacePath}:/workspace`,
      "--workdir", "/workspace",
      image, "sleep", "infinity",
    ], { encoding: "utf8", env: hostEnv() as NodeJS.ProcessEnv });
    if (result.error || result.status !== 0) {
      throw new Error(`Docker sandbox could not start: ${result.stderr || result.error?.message || "unknown reason"}`);
    }
    return new DockerExecutor(containerName, workspacePath);
  }

  private dockerArgs(args: string[], env: Record<string, string>): string[] {
    const envArgs = Object.entries(env).flatMap(([key, value]) => ["-e", `${key}=${value}`]);
    return ["exec", "-i", "--user", "10001:10001", "--workdir", "/workspace", ...envArgs, this.containerName, ...args];
  }

  private startBridge(port: number): { bridge: SpawnedProcess; proxy: Server; sockets: Set<Socket>; socketPath: string } {
    const socketPath = join(this.ensureSocketLink(), `app-${port}.sock`);
    rmSync(socketPath, { force: true });
    const bridgeEnv = {
      ...hostEnv(),
      PROOFLOOP_BRIDGE_PORT: String(port),
      PROOFLOOP_BRIDGE_SOCKET: `.proofloop/app-${port}.sock`,
    };
    const bridge = new LocalExecutor().spawn(
      ["docker", ...this.dockerArgs(["node", "-e", CONTAINER_BRIDGE], bridgeEnv)],
      { cwd: process.cwd(), env: hostEnv() },
    );
    const sockets = new Set<Socket>();
    const proxy: Server = createServer((downstream) => {
      sockets.add(downstream);
      downstream.on("close", () => sockets.delete(downstream));
      const upstream = connect({ path: socketPath });
      sockets.add(upstream);
      upstream.on("close", () => sockets.delete(upstream));
      downstream.pipe(upstream);
      upstream.pipe(downstream);
      downstream.on("error", () => upstream.destroy());
      upstream.on("error", () => downstream.destroy());
      downstream.on("close", () => upstream.destroy());
      upstream.on("close", () => downstream.destroy());
    });
    proxy.on("connection", (socket) => {
      sockets.add(socket);
      socket.on("close", () => sockets.delete(socket));
    });
    proxy.listen(port, "127.0.0.1");
    return { bridge, proxy, sockets, socketPath };
  }

  exec(args: string[], options: ExecOptions): Promise<CommandResult> {
    const dockerArgs = ["docker", ...this.dockerArgs(args, options.env)];
    return new LocalExecutor().exec(dockerArgs, { ...options, cwd: process.cwd(), env: hostEnv() });
  }

  spawn(args: string[], options: SpawnOptions): SpawnedProcess {
    const dockerArgs = ["docker", ...this.dockerArgs(args, options.env)];
    const app = new LocalExecutor().spawn(dockerArgs, { ...options, cwd: process.cwd(), env: hostEnv() });
    const bridgePort = options.env.PROOFLOOP_BRIDGE_PORT;
    if (!bridgePort) return app;
    const port = Number(bridgePort);
    const { bridge, proxy, sockets, socketPath } = this.startBridge(port);
    let stopped = false;
    proxy.on("error", () => { void app.stop(); void bridge.stop(); });
    return {
      child: app.child,
      stop: async () => {
        if (stopped) return;
        stopped = true;
        await app.stop();
        await bridge.stop();
        for (const socket of sockets) socket.destroy();
        sockets.clear();
        (proxy as unknown as { closeAllConnections?: () => void }).closeAllConnections?.();
        await new Promise<void>((done) => {
          try { proxy.close(() => done()); } catch { done(); }
        });
        rmSync(socketPath, { force: true });
      },
    };
  }

  async dispose(): Promise<void> {
    try { unlinkSync(this.socketLinkPath); } catch { /* no socket link exists */ }
    const result = spawnSync("docker", ["rm", "-f", this.containerName], { encoding: "utf8", env: hostEnv() as NodeJS.ProcessEnv });
    if (result.error || result.status !== 0) throw new Error(`Docker sandbox could not be removed: ${result.stderr || result.error?.message || "unknown reason"}`);
  }
}
