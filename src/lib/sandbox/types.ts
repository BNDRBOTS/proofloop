import type { ChildProcess } from "node:child_process";

export type CommandResult = { stdout: string; stderr: string; exitCode: number };

export type ExecOptions = {
  cwd: string;
  env: Record<string, string>;
  timeoutMs?: number;
  redact?: (text: string) => string;
};

export type SpawnOptions = {
  cwd: string;
  env: Record<string, string>;
};

export type SpawnedProcess = {
  child: ChildProcess;
  stop: () => Promise<void>;
};

export interface CommandExecutor {
  exec(args: string[], options: ExecOptions): Promise<CommandResult>;
  spawn(args: string[], options: SpawnOptions): SpawnedProcess;
  dispose(): Promise<void>;
}

export type SandboxOptions = {
  id: string;
  changeId: string;
  gitUrl: string;
  baseSha: string;
  githubPat?: string;
  workspaceRoot?: string;
  image?: string;
};

export type StartedApp = { url: string; stop: () => Promise<void> };

export interface Sandbox {
  readonly workspacePath: string;
  readFile(path: string): Promise<string>;
  writeFile(path: string, content: string): Promise<void>;
  listFiles(path?: string): Promise<string[]>;
  runCommand(command: string, options?: { timeoutMs?: number; env?: Record<string, string> }): Promise<CommandResult>;
  startApp(command: string, port: number): Promise<StartedApp>;
  commit(message: string): Promise<{ sha: string; diffText: string }>;
  push(branch: string): Promise<void>;
  dispose(): Promise<void>;
}
