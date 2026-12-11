import { LocalExecutor } from "./executors";
import { SandboxBase } from "./base";
import type { SandboxOptions } from "./types";

/** Isolated-process worktree adapter for standalone verification. Never allowed in production. */
export class LocalSandbox extends SandboxBase {
  private constructor(options: SandboxOptions) {
    super(new LocalExecutor(), options);
  }

  static async create(options: SandboxOptions): Promise<LocalSandbox> {
    if (process.env.NODE_ENV === "production") {
      throw new Error("The isolated-process adapter is not allowed in production; use the container adapter.");
    }
    const sandbox = new LocalSandbox(options);
    await sandbox.clone();
    return sandbox;
  }
}
