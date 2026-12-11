# Feature map: change pipeline

Purpose: take a plain-English request through a private workspace, a helper, retries, risk rules, checks, automatic shipping or a one-click decision, and notices.

Files: `src/lib/changes/*`, `src/lib/queue.ts`, `scripts/worker.ts`.

Flows:
1. Ask → job → workspace → helper → saved version → risk → check.
2. A failed check returns to the helper with the exact failure up to two retries; after that the person decides.
3. A routine passing change ships with no human step; a high-risk passing change waits for one click.
4. Any change the system cannot prove waits for one click and says why.
5. Every shipped change writes a notice saying what changed, what was checked and where the proof is.

Invariants: I5, I6, I7, P6. Verification: `verify/flows/*.test.ts`.
