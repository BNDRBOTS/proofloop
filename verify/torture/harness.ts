import { spawnSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { Socket } from "node:net";
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

export type TortureCheck = { name: string; run: () => Promise<void> | void };

export type TortureResult = { passed: Set<string>; failures: string[] };

export async function runChecks(checks: TortureCheck[]): Promise<TortureResult> {
  const failures: string[] = [];
  const passed = new Set<string>();
  for (const check of checks) {
    try {
      await check.run();
      passed.add(check.name);
      console.log(`TORTURE_PASS ${check.name}`);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      failures.push(`${check.name}: ${detail}`);
      console.log(`TORTURE_FAIL ${check.name}: ${detail}`);
    }
  }
  return { passed, failures };
}

export type ResponseHelper = { url: string; requests: number; stop: () => Promise<void> };

export async function startResponseHelper(responses: unknown[]): Promise<ResponseHelper> {
  let index = 0;
  let requests = 0;
  const sockets = new Set<Socket>();
  const server: Server = createServer((request, response) => {
    if (request.method !== "POST" || request.url !== "/chat/completions") {
      response.writeHead(404).end();
      return;
    }
    requests += 1;
    const body = responses[Math.min(index, responses.length - 1)];
    index += 1;
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(body ?? { choices: [{ message: { content: "No answer." } }] }));
  });
  server.on("connection", (socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("The helper address is missing.");
  return {
    url: `http://127.0.0.1:${address.port}`,
    get requests() { return requests; },
    stop: async () => {
      for (const socket of sockets) socket.destroy();
      sockets.clear();
      server.closeAllConnections?.();
      await new Promise<void>((done) => server.close(() => done()));
    },
  };
}

export function toolMessage(calls: { id?: string; name: string; arguments?: unknown }[]): unknown {
  return {
    choices: [{
      message: {
        content: null,
        tool_calls: calls.map((call, index) => ({
          id: call.id ?? `call-${index}-${Math.random().toString(36).slice(2)}`,
          type: "function",
          function: { name: call.name, arguments: typeof call.arguments === "string" ? call.arguments : JSON.stringify(call.arguments ?? {}) },
        })),
      },
    }],
  };
}

export function textMessage(content: string): unknown {
  return { choices: [{ message: { content, tool_calls: [] } }] };
}

export function createTempGitRepo(prefix: string, files: Record<string, string>): { cwd: string; sha: string } {
  const cwd = mkdtempSync(join(tmpdir(), prefix));
  for (const [path, content] of Object.entries(files)) {
    const target = join(cwd, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  const git = (args: string[]) => {
    const result = spawnSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
    return result.stdout.trim();
  };
  git(["init", "-b", "main"]);
  git(["config", "user.name", "Torture Owner"]);
  git(["config", "user.email", "torture@example.test"]);
  git(["add", "-A"]);
  git(["commit", "-m", "Start"]);
  return { cwd, sha: git(["rev-parse", "HEAD"]) };
}

export function commitTempGitFile(cwd: string, path: string, content: string): string {
  const target = join(cwd, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
  const git = (args: string[]) => {
    const result = spawnSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
    return result.stdout.trim();
  };
  git(["add", "-A"]);
  git(["commit", "-m", "Later change"]);
  return git(["rev-parse", "HEAD"]);
}

export function writeFakeDocker(): { dir: string; logPath: string; workspacePath: string } {
  const dir = mkdtempSync(join(tmpdir(), "proofloop-fake-docker-"));
  const logPath = join(dir, "calls.log");
  const workspacePath = resolve(".proofloop-data/torture-docker-workspace");
  const script = `#!/usr/bin/env node
const fs = require("node:fs");
const cp = require("node:child_process");
const argv = process.argv.slice(2);
fs.appendFileSync(process.env.FAKE_DOCKER_LOG, JSON.stringify(argv) + "\\n");
if (argv[0] === "run") { process.stdout.write("fake-container\\n"); process.exit(0); }
if (argv[0] === "rm") process.exit(0);
if (argv[0] === "exec") {
  let i = 1;
  const env = { ...process.env };
  while (i < argv.length && argv[i].startsWith("-")) {
    const arg = argv[i];
    if (arg === "-e") {
      const split = argv[i + 1].indexOf("=");
      env[argv[i + 1].slice(0, split)] = argv[i + 1].slice(split + 1);
      i += 2;
    } else if (arg === "--user" || arg === "--workdir") {
      i += 2;
    } else {
      i += 1;
    }
  }
  const container = argv[i++];
  const command = argv.slice(i);
  if (!command.length) process.exit(0);
  const internalPort = Number(env.PROOFLOOP_BRIDGE_PORT || env.PORT || 0) + 10000;
  if (env.PROOFLOOP_BRIDGE_PORT && command[0] === "bash") env.PORT = String(internalPort);
  if (env.PROOFLOOP_BRIDGE_SOCKET && command[0] === "node" && command[1] === "-e") {
    env.PROOFLOOP_BRIDGE_PORT = String(internalPort);
  }
  const result = cp.spawnSync(command[0], command.slice(1), {
    cwd: process.env.FAKE_DOCKER_WORKSPACE,
    env,
    stdio: ["ignore", "inherit", "inherit"],
  });
  process.exit(result.status ?? 1);
}
process.exit(0);
`;
  const executable = join(dir, "docker");
  writeFileSync(executable, script, "utf8");
  chmodSync(executable, 0o755);
  writeFileSync(logPath, "");
  return { dir, logPath, workspacePath };
}

export async function withFakeDocker<T>(fake: { dir: string; logPath: string; workspacePath: string }, fn: () => Promise<T> | T): Promise<T> {
  const oldPath = process.env.PATH ?? "";
  const oldLog = process.env.FAKE_DOCKER_LOG;
  const oldWorkspace = process.env.FAKE_DOCKER_WORKSPACE;
  process.env.PATH = `${fake.dir}:${oldPath}`;
  process.env.FAKE_DOCKER_LOG = fake.logPath;
  process.env.FAKE_DOCKER_WORKSPACE = fake.workspacePath;
  try {
    return await fn();
  } finally {
    process.env.PATH = oldPath;
    if (oldLog === undefined) delete process.env.FAKE_DOCKER_LOG; else process.env.FAKE_DOCKER_LOG = oldLog;
    if (oldWorkspace === undefined) delete process.env.FAKE_DOCKER_WORKSPACE; else process.env.FAKE_DOCKER_WORKSPACE = oldWorkspace;
  }
}
