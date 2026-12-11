import { InternalError } from "../errors";
import { DockerSandbox } from "./docker";
import { LocalSandbox } from "./local";
import type { Sandbox, SandboxOptions } from "./types";

export type { Sandbox, SandboxOptions, CommandResult, StartedApp } from "./types";

export async function createSandbox(options: SandboxOptions): Promise<Sandbox> {
  const mode = process.env.PROOFLOOP_SANDBOX ?? (process.env.NODE_ENV === "production" ? "docker" : "local");
  if (mode === "docker") return DockerSandbox.create(options);
  if (mode === "local") return LocalSandbox.create(options);
  throw new InternalError("The private workspace setting is not recognised.");
}
