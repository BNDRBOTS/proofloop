# BUILD PHASES

The README is the source of truth. This file records the phase order used to build it, one concern per change. Each phase ends with its verification flow at exit 0 and the P8.1 audit output pasted into `docs/EVIDENCE.md`.

| Phase | Concern | Feature map | Verification flow |
| --- | --- | --- | --- |
| P0 | Plan, feature maps, decisions, pinned stack | `docs/feature-maps/*.md`, `DECISIONS.md` | `pnpm typecheck` on the scaffold; map completeness check |
| P1 | Plain-English shell, copy, errors, crypto primitives | `docs/feature-maps/plain-english.md` | `pnpm typecheck` |
| P2 | Real PostgreSQL 17 schema, constraints, triggers, DB-native queue | `docs/feature-maps/database.md` | `pnpm migrate` against PostgreSQL 17.12 and `pnpm typecheck` |
| P3 | Deterministic risk rules, final-SHA gate, merge gate, evidence integrity | `docs/feature-maps/risk-and-gates.md` | `pnpm typecheck` |
| P4 | GitHub client, sandbox adapters, real agent tool loop, verification contract | `docs/feature-maps/sandbox-and-agent.md`, `docs/feature-maps/contract.md` | `pnpm typecheck` |
| P5 | Verification runner with a real browser and real evidence | `docs/feature-maps/verification.md` | `pnpm typecheck` |
| P6 | Change service, job handlers, decisions, auto-ship, undo, post-ship check, notifications | `docs/feature-maps/pipeline.md`, `docs/feature-maps/undo.md` | `pnpm typecheck` |
| P7 | Application pages, server actions, sign-in, proof viewer | `docs/feature-maps/plain-english.md` | `pnpm build` |
| P8 | CI gates, deployment, verification suite in `verify/`, full flows | `docs/feature-maps/ci.md` | `pnpm verify` |
| P8.1 | Final integrity audit across all invariants and phases | `verify/p8-1-audit.ts` | `pnpm audit:p8.1`, `pnpm final-sha` |

`verify/` is created only in the verification phase (P7/P8) and may be changed only in the verification phase or through the P8.1 audit phase. Application-code changes never touch `verify/` in the same commit; `verify/integrity/independence.test.ts` proves this from git history.
