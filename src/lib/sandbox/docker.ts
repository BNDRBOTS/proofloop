import { mkdir, rm, chmod } from "node:fs/promises";
import { InternalError } from "../errors";
import { dirname, resolve } from "node:path";
import { DockerExecutor, LocalExecutor } from "./executors";
import { SandboxBase } from "./base";
import type { SandboxOptions } from "./types";

/** Production adapter: real container, non-root helper, resource limits, mounted workspace. */
export class DockerSandbox extends SandboxBase {
  private constructor(options: SandboxOptions, executor: DockerExecutor) {
    super(executor, options);
  }

  protected override async prepareWorkspace(): Promise<void> {
    await rm(this.workspacePath, { recursive: true, force: true });
    await mkdir(this.workspacePath, { recursive: true });
    await chmod(this.workspacePath, 0o777);
  }

  override async push(branch: string): Promise<void> {
    const result = await new LocalExecutor().exec(
      ["git", ...this.authArgs(), "push", "origin", `+HEAD:refs/heads/${branch}`],
      { cwd: this.workspacePath, env: this.scrubbedEnv(), timeoutMs: 180000, redact: this.redact },
    );
    if (result.exitCode !== 0) throw new InternalError("I could not save the changed version to GitHub.");
  }

  static async create(options: SandboxOptions): Promise<DockerSandbox> {
    const root = options.workspaceRoot ?? resolve(process.cwd(), "sandboxes");
    const workspacePath = resolve(root, options.id);
    await rm(workspacePath, { recursive: true, force: true });
    await mkdir(workspacePath, { recursive: true });
    await chmod(workspacePath, 0o777);
    const image = options.image ?? process.env.PROOFLOOP_SANDBOX_IMAGE ?? "proofloop/sandbox:1";
    const executor = DockerExecutor.create(`proofloop-${options.id}`, workspacePath, image);
    const sandbox = new DockerSandbox(options, executor);
    await sandbox.clone(new LocalExecutor(), false);
    return sandbox;
  }
}
