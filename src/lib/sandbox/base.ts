import { appendFile, mkdir, readFile, readdir, rm, writeFile as fsWriteFile, chmod } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { InternalError } from "../errors";

const VIRTUAL_MEMORY_LIMIT = 8388608;
import { copy } from "../copy";
import type { CommandExecutor, CommandResult, Sandbox, SandboxOptions, StartedApp } from "./types";

function redactor(secrets: (string | undefined)[]): (text: string) => string {
  const values = secrets.filter((value): value is string => Boolean(value && value.length > 3));
  return (text: string) => values.reduce((acc, secret) => acc.split(secret).join("[hidden]"), text);
}

export abstract class SandboxBase implements Sandbox {
  readonly workspacePath: string;
  protected readonly redact: (text: string) => string;
  private currentApp: StartedApp | null = null;
  protected finalSha: string | null = null;

  protected constructor(
    protected readonly executor: CommandExecutor,
    protected readonly options: SandboxOptions,
  ) {
    const root = options.workspaceRoot ?? resolve(process.cwd(), "sandboxes");
    this.workspacePath = resolve(root, options.id);
    const encoded = options.githubPat ? Buffer.from(`x-access-token:${options.githubPat}`).toString("base64") : undefined;
    this.redact = redactor([options.githubPat, encoded, process.env.PROOFLOOP_MASTER_KEY]);
  }

  protected authArgs(): string[] {
    if (!this.options.githubPat || !this.options.gitUrl.startsWith("https://")) return [];
    const encoded = Buffer.from(`x-access-token:${this.options.githubPat}`).toString("base64");
    return ["-c", `http.extraheader=AUTHORIZATION: basic ${encoded}`];
  }

  protected scrubbedEnv(extra: Record<string, string> = {}): Record<string, string> {
    return {
      PATH: "/usr/local/bin:/usr/bin:/bin",
      LANG: "C.UTF-8",
      HOME: resolve(this.workspacePath, ".home"),
      ...extra,
    };
  }

  protected safePath(input: string): string {
    if (!input || isAbsolute(input) || input.includes("..") || input.includes("~")) {
      throw new InternalError("That file is outside this private workspace.");
    }
    const segments = input.split(/[\\/]/).filter(Boolean);
    if (segments.includes(".git") || segments.includes("verify")) {
      throw new InternalError(copy.why.checksChanged);
    }
    const target = resolve(this.workspacePath, input);
    const rel = relative(this.workspacePath, target);
    if (rel.startsWith("..") || rel.startsWith(sep)) throw new InternalError("That file is outside this private workspace.");
    return target;
  }

  protected assertSafeCommand(command: string): void {
    if (command.includes("..") || command.includes("~/") || /\b(sudo|su|docker|chroot|unshare|bwrap)\b/.test(command)) {
      throw new InternalError("That action is outside this private workspace.");
    }
    if (/\bverify\s*\//i.test(command) || command.includes(".git/")) {
      throw new InternalError(copy.why.checksChanged);
    }
    if (/(^|\s|>)\/(etc|proc|root|home|usr|var)\b/.test(command)) {
      throw new InternalError("That action is outside this private workspace.");
    }
  }

  protected async prepareWorkspace(): Promise<void> {
    await rm(this.workspacePath, { recursive: true, force: true });
    await mkdir(dirname(this.workspacePath), { recursive: true });
  }

  async clone(cloneExecutor: CommandExecutor = this.executor, prepare = true): Promise<void> {
    if (prepare) await this.prepareWorkspace();
    const clone = await cloneExecutor.exec(["git", ...this.authArgs(), "clone", "--no-checkout", this.options.gitUrl, this.workspacePath], {
      cwd: dirname(this.workspacePath),
      env: this.scrubbedEnv(),
      timeoutMs: 180000,
      redact: this.redact,
    });
    if (clone.exitCode !== 0) throw new InternalError(`I could not make a private copy of the project. ${this.redact(clone.stderr)}`);
    await mkdir(resolve(this.workspacePath, ".home"), { recursive: true });
    await mkdir(resolve(this.workspacePath, ".proofloop"), { recursive: true });
    await chmod(resolve(this.workspacePath, ".proofloop"), 0o777).catch(() => {});
    await appendFile(resolve(this.workspacePath, ".git/info/exclude"), "\n.home/\n.proofloop/\n");
    const branch = `proofloop/${this.options.changeId}`;
    for (const args of [
      ["checkout", "-b", branch, this.options.baseSha],
      ["config", "--local", "user.name", "ProofLoop Helper"],
      ["config", "--local", "user.email", "helper@proofloop.local"],
      ["config", "--local", "core.hooksPath", "/dev/null"],
    ]) {
      const result = await this.git(args);
      if (result.exitCode !== 0) throw new InternalError(`I could not prepare the private workspace. ${this.redact(result.stderr)}`);
    }
    await chmod(this.workspacePath, 0o777).catch(() => {});
  }

  protected git(args: string[], timeoutMs = 120000): Promise<CommandResult> {
    return this.executor.exec(["git", ...this.authArgs(), ...args], {
      cwd: this.workspacePath,
      env: this.scrubbedEnv(),
      timeoutMs,
      redact: this.redact,
    });
  }

  async readFile(path: string): Promise<string> {
    return readFile(this.safePath(path), "utf8");
  }

  async writeFile(path: string, content: string): Promise<void> {
    const target = this.safePath(path);
    await mkdir(dirname(target), { recursive: true });
    await fsWriteFile(target, content, "utf8");
  }

  async listFiles(path = "."): Promise<string[]> {
    const root = this.safePath(path === "." ? "." : path);
    const out: string[] = [];
    const walk = async (dir: string): Promise<void> => {
      for (const entry of await readdir(dir, { withFileTypes: true })) {
        if (entry.name === ".git" || entry.name === "node_modules" || entry.name === ".next" || entry.name === "verify") continue;
        const full = resolve(dir, entry.name);
        if (entry.isDirectory()) await walk(full);
        else out.push(relative(this.workspacePath, full).split(sep).join("/"));
      }
    };
    await walk(root);
    return out.sort();
  }

  async runCommand(command: string, options: { timeoutMs?: number; env?: Record<string, string> } = {}): Promise<CommandResult> {
    this.assertSafeCommand(command);
    const result = await this.executor.exec(["bash", "-lc", `ulimit -v ${VIRTUAL_MEMORY_LIMIT}; ulimit -t 60; ${command}`], {
      cwd: this.workspacePath,
      env: this.scrubbedEnv(options.env),
      timeoutMs: options.timeoutMs ?? 60000,
      redact: this.redact,
    });
    return result;
  }

  async startApp(command: string, port: number): Promise<StartedApp> {
    this.assertSafeCommand(command);
    const spawned = this.executor.spawn(["bash", "-lc", `ulimit -v ${VIRTUAL_MEMORY_LIMIT}; ${command}`], {
      cwd: this.workspacePath,
      env: this.scrubbedEnv({ PORT: String(port), NODE_ENV: "production", PROOFLOOP_BRIDGE_PORT: String(port) }),
    });
    const url = `http://127.0.0.1:${port}`;
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt += 1) {
      if (spawned.child.exitCode !== null) break;
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
        if (response.ok) { ready = true; break; }
      } catch {}
      await new Promise((done) => setTimeout(done, 500));
    }
    if (!ready) {
      await spawned.stop();
      throw new InternalError("I could not open the app in the private workspace.");
    }
    const app: StartedApp = { url, stop: async () => { await spawned.stop(); if (this.currentApp === app) this.currentApp = null; } };
    this.currentApp = app;
    return app;
  }

  async commit(message: string): Promise<{ sha: string; diffText: string }> {
    const add = await this.git(["add", "-A"]);
    if (add.exitCode !== 0) throw new InternalError("I could not gather the changed files.");
    const commit = await this.git(["commit", "-m", message]);
    if (commit.exitCode !== 0) throw new InternalError(copy.why.noChangeMade);
    const shaResult = await this.git(["rev-parse", "HEAD"]);
    const sha = shaResult.stdout.trim();
    const diffResult = await this.git(["-c", "core.pager=cat", "diff", `${this.options.baseSha}..${sha}`, "--", "."]);
    this.finalSha = sha;
    return { sha, diffText: diffResult.stdout };
  }

  async push(branch: string): Promise<void> {
    const result = await this.git(["push", "origin", `+HEAD:refs/heads/${branch}`], 180000);
    if (result.exitCode !== 0) throw new InternalError("I could not save the changed version to GitHub.");
  }

  async dispose(): Promise<void> {
    if (this.currentApp) await this.currentApp.stop();
    await this.executor.dispose();
    await rm(this.workspacePath, { recursive: true, force: true });
  }
}
