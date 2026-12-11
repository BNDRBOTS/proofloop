# Feature map: undo and after-shipping check

Purpose: every shipped change has a working one-click "Undo this change"; after shipping, the checks run again and a failure alerts the person immediately with undo offered.

Files: `src/lib/changes/undo.ts`, `src/lib/changes/service.ts`, `src/app/app/actions.ts`, `src/app/app/changes/[id]/page.tsx`.

Flows:
1. After shipping, re-run the checks against the shipped version. A failure writes an immediate notice with undo offered.
2. "Undo this change" puts the project back, re-runs the checks on the result, and records the undo only after the result passes.
3. The database refuses to record an undo without a passed undo check.

Invariants: I6, I8. Verification: `verify/flows/undo.test.ts`, `verify/unit/database.test.ts`.
