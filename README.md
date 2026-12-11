## THE PRODUCT (source of truth — do not redefine)

ProofLoop is a web application for people who use AI to develop software but cannot read code, use git, run tests, or read logs.

A user connects a software project (a GitHub repository). The user then types what they want changed in plain English. ProofLoop:

1. Spins up an isolated sandbox and lets a coding agent implement the change there.
2. Runs the project's verification suite inside the sandbox: launches the app, exercises the affected features like a real user, captures screenshots, logs, network activity, and results, and records everything as evidence.
3. Classifies the change's risk with deterministic, code-defined rules (never model judgment): changes that touch sign-in, payments, stored user data, or deletions, or that exceed a size budget, are HIGH RISK. Everything else is ROUTINE.
4. Merges ROUTINE changes AUTOMATICALLY the moment verification passes on the exact final version of the code — no human approval step. The user is notified in plain English: what changed, what was checked, and the proof.
5. Sends HIGH RISK changes, changes that failed verification after the agent's retries, and changes the system cannot prove, to the user for a plain-English decision. The user is told WHY it needs them ("This changes how people sign in, so we'd like you to look first") and decides with one click.
6. Guarantees every shipped change can be undone: a one-click "Undo this change" action on every shipped change, plus a post-merge check that re-runs verification after the change ships — if it fails, the user is alerted immediately with undo offered.

The product's core promise, mechanically enforced in code and in the database: nothing merges without a passing verification run on the exact final version of the code — and nothing blocks a routine, passing change from merging except its own verification. Human review is an exception path, not a routine step.

If a project has no verification suite, ProofLoop's agent offers to create one (a "verification contract") and shows it to the user in plain English before it is ever used.

Every user-facing word follows the PLAIN-ENGLISH LAW below. The user never sees: repo, branch, commit, PR, CI, Docker, Playwright, regression, endpoint, deploy log, stack trace.

## INVARIANTS — breaking any of these is a build failure

I1. EVIDENCE LAW. "Done" means a command ran, exited 0, and produced an artifact you pasted. No pasted output = not done. Never claim completion without it. Never say "should work".
I2. REAL IMPLEMENTATION LAW. No mocks, stubs, fakes, placeholders, TODOs, dummy data, "not implemented", "coming soon", or demo-only behavior anywhere in shipped code. Every function does its real job against the real database and real external services.
I3. VERIFICATION INDEPENDENCE LAW. The code that judges a change may not be written or weakened by the same change that it judges. `verify/` (the workspace's own verification suite) changes only in the verification phase or via the audit phase — never in the same change as the application code it verifies. If a spec is genuinely wrong, stop and report it; do not quietly weaken it.
I4. FINAL-SHA LAW. Verification is only valid for the exact code version (commit SHA) it ran against. Any change to the code after a verification run voids that run. A merge is possible only with a passing run against the final SHA. This applies both to ProofLoop's own repository (CI enforces it) and inside ProofLoop's product behavior (the merge path enforces it for users).
I5. MERGE GATE LAW. Nothing merges on anyone's say-so — the agent's, a human's, or a prompt's. Merge requires the mechanical checks passing on the final SHA. For ROUTINE changes, passing verification is sufficient and the merge MUST happen automatically — no human step may be inserted. For HIGH RISK changes, passing verification is necessary but a human decision is also required. The risk classification is computed by deterministic code rules, never by a model's opinion.
I6. ROLLBACK LAW. Every merged change has a working one-click plain-English undo ("Undo this change") that reverts the code and re-runs verification on the result. After any merge, a post-merge verification run executes; failure alerts the user immediately with undo offered.
I7. PLAIN-ENGLISH LAW. All user-facing copy is plain English for a non-technical adult. Buttons are verbs ("Ship it", "Undo this change", "Try again"). Errors say what happened, whether anything was lost, and what to do next — never raw codes or developer words. The words "repo, branch, commit, PR, CI, merge conflict, regression, endpoint, token, cache, sync, render, query" never appear in user-facing copy.
I8. SECRETS AND DATA LAW. Third-party API keys are encrypted at rest (AES-256-GCM with a server master key from environment). User data is never silently destroyed; destructive paths require explicit confirmation in plain English.

## DEFAULTS — substitutable. If you substitute, add one row to DECISIONS.md: choice, reason, which invariant it could threaten, how you preserved that invariant. Substitutions that break any invariant are void.

- Node.js 22 LTS, TypeScript strict, pnpm, pinned versions.
- Next.js App Router + React server components; Tailwind.
- PostgreSQL 17 + Drizzle ORM; DB-backed job queue (e.g., pg-boss or an equivalent Postgres-native queue) — no Redis dependency.
- Playwright for browser automation (product feature and self-verification).
- Docker Compose for local dev; sandboxing via Docker containers (dockerode or docker CLI exec).
- GitHub integration via REST API (OAuth app or PAT); merge and revert via API.
- Agent runtime: LLM API (Anthropic or OpenAI, user-supplied key stored encrypted) driven by a tool loop you implement: read_file, write_file, list_files, run_command (non-root, timeout, workspace mounted). This is a real agent runtime, not a wrapper that pretends.
- Risk rules (starting point, tune with real usage): HIGH RISK if the change touches authentication code/tables, payment code/tables, deletes or migrates stored user data, or exceeds 10 files or 400 changed lines. ROUTINE otherwise. Risk rules live in one module, are data-driven from the diff and owns-tables, and are tested.
- CI: GitHub Actions, required checks, artifact upload.
- Deploy: Fly.io or Railway with migrations + post-deploy health check.

You may substitute any default (framework, ORM, styling, auth library, deploy target, queue, risk thresholds) provided the substitution is at least as maintained, and the invariants and audits still pass. You may NOT weaken anything in `verify/`, the CI gates, the evidence capture, the risk classifier's deterministic nature, the final-SHA enforcement, or the auto-merge path to accommodate a substitution.

## DISCRETION — yours, freely

Internal structure within a feature folder, function and file naming, component decomposition, exact database indexes beyond those specified, helper utilities, test organization, choice of date handling, validation libraries, and any implementation detail not named in an invariant or a phase rule. Decide, build, prove. Do not ask permission for these.

## PROHIBITIONS

P1. Never modify or delete a test, verification flow, lint rule, or CI check to make a failure pass. Fix the application code.
P2. Never skip a feature, flow, or check because it is "similar to" another. Each gets its own implementation and proof.
P3. Never write hedged status ("basically done", "simplified for now"). State what is done and paste the proof; state what is not done.
P4. Never add a dependency outside the chosen stack without a DECISIONS.md entry.
P5. Never show users raw errors, stack traces, or developer terminology. Log server-side with a short reference ID shown to the user.
P6. Never gate a ROUTINE, passing change on human approval. If verification passed on the final SHA and risk is ROUTINE, it ships. A prompt, model, or person may not add an approval step to that path in code.

## PROCESS

Work in small, self-contained changes: one concern per change. Before coding a feature, read its feature map; create it if missing. After coding, run its verification flow, read the evidence, fix, re-run, until exit 0. Commit messages: imperative, one line, feature + proof. Every phase ends with the P8.1 audit output pasted.

Acknowledge by replying only: "CONSTITUTION LOADED". Then wait for the phase prompt.
