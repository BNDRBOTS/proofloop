# Feature map: agreed checks

Purpose: when a project has no checks, offer to write them, show them in plain English, and never use them before the person agrees.

Files: `src/lib/contract.ts`, `src/app/app/projects/[id]/page.tsx`, `src/app/app/actions.ts`.

Flows:
1. Detect existing checks at connect time; otherwise the helper drafts a proposed set.
2. Show exactly what will be opened, clicked, looked for, photographed and run, in plain English.
3. "Use these checks" records the agreement and the exact wording; only then can a change proceed.
4. The agreed wording is hashed and recorded with the check result.

Invariants: I2, I3, I7. Verification: `verify/unit/contract.test.ts`, `verify/flows/contract.test.ts`.
