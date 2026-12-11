# Feature map: sandbox and helper

Purpose: make the change in an isolated workspace using a real model-driven tool loop with read_file, write_file, list_files and run_command.

Files: `src/lib/sandbox/*`, `src/lib/agent/*`, `src/lib/crypto.ts`.

Flows:
1. Create a private workspace from the project's exact saved starting point.
2. The helper reads files, writes files, lists files and runs commands through the sandbox; every call is a real tool result.
3. Commands run as a non-root user, with a timeout, a scrubbed environment, resource limits and workspace-mounted paths.
4. The helper's edits become one saved version; that version alone is checked and shipped.
5. Changes to the project's own checks are refused, not quietly accepted.

Invariants: I2, I3, I8. Verification: `verify/unit/sandbox.test.ts`, `verify/unit/agent.test.ts`, `verify/flows/independence.test.ts`.
