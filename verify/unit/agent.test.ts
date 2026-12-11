import assert from "node:assert/strict";
import { AGENT_TOOLS } from "../../src/lib/agent/runtime";

export async function runAgentUnit(): Promise<void> {
  assert.equal(AGENT_TOOLS.length, 5);
  const names: string[] = AGENT_TOOLS.map((tool) => tool.function.name);
  for (const name of ["read_file", "write_file", "list_files", "run_command", "finish"]) assert.ok(names.includes(name));
  console.log("AGENT_UNIT_OK", names.join(","));
}
