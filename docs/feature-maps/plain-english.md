# Feature map: plain English

Purpose: every word a person reads is plain English; buttons are verbs; errors say what happened, whether anything was lost, and what to do next, with a short reference number instead of raw detail.

Files: `src/lib/copy.ts`, `src/lib/errors.ts`, `src/components/*`, `src/app/**`.

Flows: sign in, connect a project, ask for a change, read what is happening, read why a decision is needed, ship, stop, retry, read the proof, undo, read notices.

Forbidden words: repo, branch, commit, PR, CI, Docker, Playwright, regression, endpoint, deploy log, stack trace, merge conflict, token, cache, sync, render, query.

Invariants: I7, P5. Verification: `verify/unit/plain-english.test.ts`, `verify/browser/app.test.ts`.
