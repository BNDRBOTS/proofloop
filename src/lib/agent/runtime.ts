import { InternalError } from "../errors";
import type { Sandbox } from "../sandbox/types";

export type ModelConfig = { baseUrl: string; apiKey: string; model: string };

type ChatMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
};

type ToolCall = { id: string; name: string; arguments: Record<string, unknown> };

export type AgentStep = { tool: string; arguments: Record<string, unknown>; result: string; exitCode?: number };
export type AgentResult = { summary: string; steps: AgentStep[]; toolCalls: number };

export const AGENT_TOOLS = [
  {
    type: "function" as const,
    function: {
      name: "read_file",
      description: "Read one text file from the private workspace.",
      parameters: {
        type: "object",
        properties: { path: { type: "string", description: "The file to read, relative to the workspace." } },
        required: ["path"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "write_file",
      description: "Write one text file in the private workspace. Never change the checks.",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "The file to write, relative to the workspace." },
          content: { type: "string", description: "The complete new contents of the file." },
        },
        required: ["path", "content"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "list_files",
      description: "List the files in the private workspace.",
      parameters: {
        type: "object",
        properties: { path: { type: "string", description: "The folder to list, or a dot for the whole workspace." } },
        required: ["path"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "run_command",
      description: "Run a short command in the private workspace as a non-root helper.",
      parameters: {
        type: "object",
        properties: {
          command: { type: "string", description: "The command to run." },
          timeoutMs: { type: "number", description: "How long to wait, at most 60000." },
        },
        required: ["command"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "finish",
      description: "Say that the change is complete and give a short plain-English summary.",
      parameters: {
        type: "object",
        properties: { summary: { type: "string", description: "What changed, in one plain sentence." } },
        required: ["summary"],
      },
    },
  },
] as const;

function stringArg(args: Record<string, unknown>, key: string): string {
  const value = args[key];
  if (typeof value !== "string" || value.length === 0) throw new InternalError(`The helper left out ${key}.`);
  return value;
}

async function executeTool(call: ToolCall, sandbox: Sandbox): Promise<{ result: string; exitCode?: number; finished: boolean; summary?: string }> {
  switch (call.name) {
    case "read_file": {
      const path = stringArg(call.arguments, "path");
      return { result: await sandbox.readFile(path), finished: false };
    }
    case "write_file": {
      const path = stringArg(call.arguments, "path");
      const content = stringArg(call.arguments, "content");
      await sandbox.writeFile(path, content);
      return { result: `Saved ${path}.`, finished: false };
    }
    case "list_files": {
      const path = typeof call.arguments.path === "string" ? call.arguments.path : ".";
      return { result: JSON.stringify(await sandbox.listFiles(path)), finished: false };
    }
    case "run_command": {
      const command = stringArg(call.arguments, "command");
      const timeoutMs = typeof call.arguments.timeoutMs === "number" ? Math.min(Math.max(call.arguments.timeoutMs, 1000), 60000) : 60000;
      const output = await sandbox.runCommand(command, { timeoutMs });
      return { result: JSON.stringify({ stdout: output.stdout, stderr: output.stderr, exitCode: output.exitCode }), exitCode: output.exitCode, finished: false };
    }
    case "finish": {
      const summary = stringArg(call.arguments, "summary").trim();
      if (summary.length === 0) throw new InternalError("The helper finished without a plain-English summary.");
      return { result: summary, finished: true, summary };
    }
    default:
      throw new InternalError(`The helper asked for an unknown action: ${call.name}`);
  }
}

/** Real OpenAI-compatible model API and a real tool loop. No test-only branch exists. */
export async function runAgentLoop(input: {
  requestText: string;
  projectName: string;
  sandbox: Sandbox;
  model: ModelConfig;
  maxSteps?: number;
}): Promise<AgentResult> {
  const baseUrl = input.model.baseUrl.replace(/\/$/, "");
  const messages: ChatMessage[] = [
    {
      role: "system",
      content: "You are a careful coding helper. Use the provided tools to inspect the workspace, make exactly the change the person asked for, run a short command to confirm it, and then call finish last. Never change the checks. Write complete files. Keep going until the change is done.",
    },
    { role: "user", content: `Project: ${input.projectName}. Change requested: ${input.requestText}` },
  ];
  const steps: AgentStep[] = [];
  const maxSteps = input.maxSteps ?? 12;
  if (maxSteps < 1) throw new InternalError("The helper needs at least one step.");
  let successfulCommand = false;
  let commandFailed = false;

  for (let step = 0; step < maxSteps; step += 1) {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.model.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: input.model.model,
        messages,
        tools: AGENT_TOOLS,
        tool_choice: "auto",
        temperature: 0,
        max_tokens: 1024,
      }),
      signal: AbortSignal.timeout(180000),
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 500);
      throw new InternalError(`The helper could not answer (${response.status}): ${detail}`);
    }
    const body = (await response.json()) as {
      choices?: { message?: { content?: string | null; tool_calls?: { id: string; type?: string; function: { name: string; arguments: string } }[] } }[];
    };
    const message = body.choices?.[0]?.message;
    if (!message) throw new InternalError("The helper sent back an empty answer.");
    const rawCalls = message.tool_calls;
    if (!Array.isArray(rawCalls) || rawCalls.length === 0) {
      throw new InternalError("The helper did not say it had finished the change.");
    }
    const parsedCalls: ToolCall[] = rawCalls.map((raw) => {
      if (!raw || typeof raw.id !== "string" || raw.id.length === 0 || !raw.function
          || typeof raw.function.name !== "string" || typeof raw.function.arguments !== "string") {
        throw new InternalError("The helper sent back an unusable action.");
      }
      let args: unknown;
      try { args = JSON.parse(raw.function.arguments); }
      catch { throw new InternalError("The helper sent back an unusable action."); }
      if (!args || typeof args !== "object" || Array.isArray(args)) throw new InternalError("The helper sent back an unusable action.");
      return { id: raw.id, name: raw.function.name, arguments: args as Record<string, unknown> };
    });
    const finishIndex = parsedCalls.findIndex((call) => call.name === "finish");
    if (finishIndex >= 0 && finishIndex !== parsedCalls.length - 1) {
      throw new InternalError("The helper tried to do more work after saying it had finished.");
    }
    messages.push({
      role: "assistant",
      content: message.content ?? null,
      tool_calls: parsedCalls.map((call) => ({
        id: call.id,
        type: "function" as const,
        function: { name: call.name, arguments: JSON.stringify(call.arguments) },
      })),
    });
    for (const call of parsedCalls) {
      const executed = await executeTool(call, input.sandbox);
      steps.push({ tool: call.name, arguments: call.arguments, result: executed.result, exitCode: executed.exitCode });
      messages.push({ role: "tool", tool_call_id: call.id, content: executed.result });
      if (call.name === "run_command") {
        if (executed.exitCode === 0) successfulCommand = true;
        else commandFailed = true;
      }
      if (executed.finished) {
        if (!successfulCommand) throw new InternalError("The helper did not confirm the change with a clean command.");
        if (commandFailed) throw new InternalError("The helper finished after a command did not finish cleanly.");
        const status = await input.sandbox.runCommand("git status --porcelain", { timeoutMs: 10000 });
        if (status.exitCode !== 0 || status.stdout.trim().length === 0) {
          throw new InternalError("The helper said the change was complete before making one.");
        }
        return { summary: executed.summary ?? "", steps, toolCalls: steps.length };
      }
    }
  }
  throw new InternalError("The helper did not say it had finished the change.");
}
