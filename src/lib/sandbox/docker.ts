import { mkdir, rm, chmod } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { DockerExecutor } from "./executors";
import { SandboxBase } from "./base";
import type { SandboxOptions } from "./types";

/** Production adapter: real container, non-root helper, resource limits, mounted workspace. */
export class DockerSandbox extends SandboxBase {
  private constructor(options: SandboxOptions, executor: DockerExecutor) {
    super(executor, options);
  }

  protected override async prepareWorkspace(): Promise<void> {
    await mkdir(this.workspacePath, { recursive: true });
    await chmod(this.workspacePath, 0o777);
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
    await sandbox.clone();
    return sandbox;
  }
}
