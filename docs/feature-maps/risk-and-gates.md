# Feature map: risk, final saved version, shipping gate

Purpose: decide risk with deterministic code rules from the diff and owned tables; allow shipping only with a passed check of the exact final saved version; ship routine passing changes automatically.

Files: `src/lib/risk.ts`, `src/lib/final-sha.ts`, `src/lib/merge-gate.ts`, `src/lib/evidence.ts`.

Flows:
1. Parse the saved diff into files, added/removed lines, deleted files and owned tables.
2. Apply ordered data-driven rules: sign-in, payments, stored person data, deletions, more than 10 files or 400 changed lines.
3. A new saved version voids all earlier checks; the ship gate re-reads the change, the check, any decision, and the database triggers.
4. Routine + passed check = automatic ship job. High-risk + passed check = one-click decision. Failed or unprovable = one-click decision.

Invariants: I3, I4, I5, P1, P6. Verification: `verify/unit/risk.test.ts`, `verify/unit/final-sha.test.ts`, `verify/flows/auto-ship.test.ts`, `verify/flows/high-risk.test.ts`.
