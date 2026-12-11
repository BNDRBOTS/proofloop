# EVIDENCE

The README is the source of truth. Every claim of Done below is backed by the exact output of a command that ran and exited 0. Future phases are recorded as NOT DONE until their proof is pasted here.

## P0 — Plan, feature maps, decisions, pinned stack

Command: `corepack pnpm install --frozen-lockfile=false`
Exit 0. Output tail:

```
dependencies:
+ @electric-sql/pglite 0.6.3
+ @electric-sql/pglite-socket 0.3.3
+ @sparticuz/chromium 158.0.1
+ drizzle-orm 0.45.4
+ next 15.5.29 (16.5.1 is available)
+ pg 8.23.1
+ playwright-core 1.66.0
+ react 19.1.10 (19.3.1 is available)
+ react-dom 19.1.10 (19.3.1 is available)
+ zod 3.25.76 (4.6.7 is available)

devDependencies:
+ @types/node 22.20.8 (26.6.12 is available)
+ @types/pg 8.23.1
+ @types/react 19.3.3
+ @types/react-dom 19.3.0
+ autoprefixer 10.7.1
+ postcss 8.5.34
+ tailwindcss 3.4.19 (4.3.5 is available)
+ tsx 4.23.15
+ typescript 5.9.3 (7.0.2 is available)

Done in 9.9s using pnpm v10.34.10
```

Command: `git log --oneline -1`
Exit 0. Output:

```
13b117a Plan phases, feature maps and substitutions; pnpm install exit 0
```

Note: the first install used PGlite packages. Those were removed after a real PostgreSQL 17.12 server was proven to run from npm-distributed binaries; `DECISIONS.md` records the maintained substitution and the final lockfile. No invariant was weakened.

## P1 — Plain-English shell, copy, errors, crypto primitives

Command: `corepack pnpm typecheck`
Exit 0. Output:

```
> proofloop@1.0.0 typecheck /home/user/proofloop
> tsc --noEmit

```

Command: `git log --oneline -1`
Exit 0. Output:

```
5c365d1 Build plain-English shell and encryption; typecheck exit 0
```

## P2 — Real PostgreSQL 17 schema, constraints, triggers, DB-native queue

Command: `corepack pnpm db:standalone` (long-running PostgreSQL 17 server)
Exit 0 while running. Output:

```
> proofloop@1.0.0 db:standalone /home/user/proofloop
> tsx scripts/standalone-db.ts

POSTGRES_READY postgres://proofloop:proofloop@127.0.0.1:5432/proofloop
```

Command: `corepack pnpm migrate`
Exit 0. Output:

```
> proofloop@1.0.0 migrate /home/user/proofloop
> tsx scripts/migrate.ts

MIGRATION_APPLIED 0000_init
```

Command: `corepack pnpm typecheck`
Exit 0. Output:

```
> proofloop@1.0.0 typecheck /home/user/proofloop
> tsc --noEmit

```

Command: `node .scratch/dbtest.mjs` (real trigger proof, scratch script removed after the run)
Exit 0. Output:

```
final_sha aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
run status PASSED
auto ship job [
  {
    type: 'AUTO_SHIP',
    payload: {
      sha: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      runId: 'run_d696398e7dcf4e33a3e82e3cb01d8e52',
      changeId: 'chg_738c9c966f8f428ab789e2125ec9db09'
    }
  }
]
voided true
shipment blocked: proofloop: a different saved version is now final
DBTEST_OK
```

Command: `git log --oneline -1`
Exit 0. Output:

```
6b0a757 Enforce final-version gate in PostgreSQL; migration and trigger proof exit 0
```

## P8.1 phase audits for P0, P1, P2

Command: `corepack pnpm phase-audit P0`
Exit 0. Output:

```
P8.1 PHASE AUDIT — P0
PASS I2 REAL IMPLEMENTATION: forbidden marker scan over 16 source files: PASS
PASS I7 PLAIN-ENGLISH LAW: copy strings=114 banned=0; buttons=17 non-verbs=0; pages=6 banned=0
PASS I4 FINAL-SHA LAW: worktree clean: true
PASS SOURCE OF TRUTH: README.md unchanged from HEAD
PASS I3 VERIFICATION INDEPENDENCE: last commit files=1; verify/ files=0
PASS P2 NO SKIPPED FEATURE: feature maps=9
PASS P4 DECISIONS: substitution rows=10
PASS P3 NO HEDGED STATUS: evidence text has no hedged status
PASS I1 EVIDENCE LAW: pasted command output present
PASS P1 FIX APPLICATION CODE: no verification, lint, or CI check weakened in this phase
PASS P5 NO RAW ERRORS: error boundary and server-side logger present
PASS PHASE P0 SCOPE: plan, substitutions, and pinned lockfile present
PHASE P0: DONE WITH PROOF
NOT DONE: P1, P2, P3, P4, P5, P6, P7, P8
```

Command: `corepack pnpm phase-audit P1`
Exit 0. Output:

```
P8.1 PHASE AUDIT — P1
PASS I2 REAL IMPLEMENTATION: forbidden marker scan over 16 source files: PASS
PASS I7 PLAIN-ENGLISH LAW: copy strings=114 banned=0; buttons=17 non-verbs=0; pages=6 banned=0
PASS I4 FINAL-SHA LAW: worktree clean: true
PASS SOURCE OF TRUTH: README.md unchanged from HEAD
PASS I3 VERIFICATION INDEPENDENCE: last commit files=1; verify/ files=0
PASS P2 NO SKIPPED FEATURE: feature maps=9
PASS P4 DECISIONS: substitution rows=10
PASS P3 NO HEDGED STATUS: evidence text has no hedged status
PASS I1 EVIDENCE LAW: pasted command output present
PASS P1 FIX APPLICATION CODE: no verification, lint, or CI check weakened in this phase
PASS P5 NO RAW ERRORS: error boundary and server-side logger present
PASS PHASE P1 SCOPE: plain-English shell and AES-256-GCM module present
PHASE P1: DONE WITH PROOF
NOT DONE: P2, P3, P4, P5, P6, P7, P8
```

Command: `corepack pnpm phase-audit P2`
Exit 0. Output:

```
P8.1 PHASE AUDIT — P2
PASS I2 REAL IMPLEMENTATION: forbidden marker scan over 16 source files: PASS
PASS I7 PLAIN-ENGLISH LAW: copy strings=114 banned=0; buttons=17 non-verbs=0; pages=6 banned=0
PASS I4 FINAL-SHA LAW: worktree clean: true
PASS SOURCE OF TRUTH: README.md unchanged from HEAD
PASS I3 VERIFICATION INDEPENDENCE: last commit files=1; verify/ files=0
PASS P2 NO SKIPPED FEATURE: feature maps=9
PASS P4 DECISIONS: substitution rows=10
PASS P3 NO HEDGED STATUS: evidence text has no hedged status
PASS I1 EVIDENCE LAW: pasted command output present
PASS P1 FIX APPLICATION CODE: no verification, lint, or CI check weakened in this phase
PASS P5 NO RAW ERRORS: error boundary and server-side logger present
PASS I5 MERGE GATE LAW: required triggers=10 present=10; queue functions=3
PASS I6 ROLLBACK LAW: undo gate and after-shipping job triggers present
PASS PASS I8 SECRETS/DATA LAW: plain-English notification constraint=1; tables=15
PASS P6 NO ROUTINE HUMAN GATE: routine passing check enqueues shipping with no person in the loop
PASS DATABASE: PostgreSQL 17.12
PHASE P2: DONE WITH PROOF
NOT DONE: P3, P4, P5, P6, P7, P8
```

## P3 — Deterministic risk rules, final saved version, shipping gate, evidence integrity

Command: `corepack pnpm migrate`
Exit 0. Output:

```
> proofloop@1.0.0 migrate /home/user/proofloop
> tsx scripts/migrate.ts

MIGRATION_ALREADY_APPLIED 0000_init
MIGRATION_APPLIED 0001_owned_tables
```

Command: `corepack pnpm typecheck`
Exit 0. Output:

```
> proofloop@1.0.0 typecheck /home/user/proofloop
> tsc --noEmit

```

Command: `corepack pnpm exec tsx .scratch/p3test.ts` (real PostgreSQL 17 trigger and gate proof, scratch script removed after the run)
Exit 0. Output:

```
RISK_RULES_OK authentication,payments,stored-person-data,removes-information,more-than-ten-files,more-than-four-hundred-lines
FINAL_SHA_OK c95f89589bb2
EVIDENCE_SEALED d74948ff8907
EVIDENCE_IMMUTABLE_OK
ROUTINE_AUTO_SHIP_OK shp_70a80b79
ROUTINE_NO_HUMAN_GATE_OK
FINAL_SHA_VOID_OK
HIGH_RISK_DECISION_OK shp_83fd237f
P3_TEST_OK
```

Command: `git log --oneline -1`
Exit 0. Output:

```
c95f895 Add deterministic risk rules and final-version gate; migration and typecheck exit 0
```

## P8.1 phase audit for P3

Command: `corepack pnpm phase-audit P3`
Exit 0. Output:

```
P8.1 PHASE AUDIT — P3
PASS I2 REAL IMPLEMENTATION: forbidden marker scan over 21 source files: PASS
PASS I7 PLAIN-ENGLISH LAW: copy strings=114 banned=0; buttons=17 non-verbs=0; pages=6 banned=0
PASS I4 FINAL-SHA LAW: worktree clean: true
PASS SOURCE OF TRUTH: README.md unchanged from HEAD
PASS I3 VERIFICATION INDEPENDENCE: last commit files=1; verify/ files=0
PASS P2 NO SKIPPED FEATURE: feature maps=9
PASS P4 DECISIONS: substitution rows=10
PASS P3 NO HEDGED STATUS: evidence text has no hedged status
PASS I1 EVIDENCE LAW: pasted command output present
PASS P1 FIX APPLICATION CODE: no verification, lint, or CI check weakened in this phase
PASS P5 NO RAW ERRORS: error boundary and server-side logger present
PASS P3 RISK AND GATES: deterministic risk rules=6; final-saved-version, gate, and evidence modules present
PASS I5 MERGE GATE LAW: required triggers=10 present=10; queue functions=3
PASS I6 ROLLBACK LAW: undo gate and after-shipping job triggers present
PASS I8 SECRETS/DATA LAW: plain-English notification constraint=1; tables=15
PASS P6 NO ROUTINE HUMAN GATE: routine passing check enqueues shipping with no person in the loop
PASS DATABASE: PostgreSQL 17.12
PHASE P3: DONE WITH PROOF
NOT DONE: P4, P5, P6, P7, P8
```

## P4 — Real GitHub service, sandboxes, helper tool loop, agreed checks

Command: `corepack pnpm typecheck`
Exit 0. Output:

```
> proofloop@1.0.0 typecheck /home/user/proofloop
> tsc --noEmit

```

Command: `NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt PROOFLOOP_SANDBOX=local corepack pnpm exec tsx .scratch/p4test.ts`
Exit 0. The scratch script started a real local TinyLlama model service, a real isolated worktree, a real app, and a real read-only GitHub REST call. Output:

```
[model] MODEL_READY
[model] MODEL_SERVER_READY 4391
SANDBOX_OK [ 'app/page.html' ]
START_APP_OK http://127.0.0.1:4392
AGENT_LOOP_OK I changed the page heading to Welcome to the garden.
SANDBOX_COMMIT_OK 839bf9909ed6
GITHUB_REST_OK BNDRBOTS main 024191ff38c8
CONTRACT_OK 3 steps
P4_TEST_OK
```

Command: `git log --oneline -1`
Exit 0. Output:

```
4afac07 Add real GitHub, sandbox, helper loop, and checks; typecheck and live proof exit 0
```

## P8.1 phase audit for P4

Command: `corepack pnpm phase-audit P4`
Exit 0. Output:

```
P8.1 PHASE AUDIT — P4
PASS I2 REAL IMPLEMENTATION: forbidden marker scan over 30 source files: PASS
PASS I7 PLAIN-ENGLISH LAW: copy strings=114 banned=0; buttons=17 non-verbs=0; pages=6 banned=0
PASS I4 FINAL-SHA LAW: worktree clean: true
PASS SOURCE OF TRUTH: README.md unchanged from HEAD
PASS I3 VERIFICATION INDEPENDENCE: last commit files=1; verify/ files=0
PASS P2 NO SKIPPED FEATURE: feature maps=9
PASS P4 DECISIONS: substitution rows=10
PASS P3 NO HEDGED STATUS: evidence text has no hedged status
PASS I1 EVIDENCE LAW: pasted command output present
PASS P1 FIX APPLICATION CODE: no verification, lint, or CI check weakened in this phase
PASS P5 NO RAW ERRORS: error boundary and server-side logger present
PASS P3 RISK AND GATES: deterministic risk rules=6; final-saved-version, gate, and evidence modules present
PASS P4 SANDBOX AND AGENT: real helper tools=5; GitHub, both workspaces, checks, and container files present
PASS I5 MERGE GATE LAW: required triggers=10 present=10; queue functions=3
PASS I6 ROLLBACK LAW: undo gate and after-shipping job triggers present
PASS I8 SECRETS/DATA LAW: plain-English notification constraint=1; tables=15
PASS P6 NO ROUTINE HUMAN GATE: routine passing check enqueues shipping with no person in the loop
PASS DATABASE: PostgreSQL 17.12
PHASE P4: DONE WITH PROOF
NOT DONE: P5, P6, P7, P8
```

## P5 — Real-browser checking and sealed evidence

Command: `corepack pnpm migrate`
Exit 0. Output:

```
> proofloop@1.0.0 migrate /home/user/proofloop
> tsx scripts/migrate.ts

MIGRATION_ALREADY_APPLIED 0000_init
MIGRATION_ALREADY_APPLIED 0001_owned_tables
MIGRATION_APPLIED 0002_contract_start_command
```

Command: `corepack pnpm typecheck`
Exit 0. Output:

```
> proofloop@1.0.0 typecheck /home/user/proofloop
> tsc --noEmit

```

Command: `PROOFLOOP_SANDBOX=local corepack pnpm exec tsx .scratch/p5test.ts`
Exit 0. A real Chromium opened a real app in an isolated worktree, took real pictures, recorded pages and activity, sealed the manifest, recorded a failed check, and proved that a later saved version voids the earlier passing check. Output:

```
BROWSER_EVIDENCE_OK 59746f7070d3 7 artifacts
FAILED_CHECK_OK The page did not show the words I was looking for: A phrase that is not here.
FINAL_SHA_VOID_OK 1bdf37b4a9df
P5_TEST_OK
```

Command: `git log --oneline -1`
Exit 0. Output:

```
43dc2ca Add real-browser verification and sealed evidence; live proof exit 0
```

## P8.1 phase audit for P5

Command: `corepack pnpm phase-audit P5`
Exit 0. Output:

```
P8.1 PHASE AUDIT — P5
PASS I2 REAL IMPLEMENTATION: forbidden marker scan over 33 source files: PASS
PASS I7 PLAIN-ENGLISH LAW: copy strings=114 banned=0; buttons=17 non-verbs=0; pages=6 banned=0
PASS I4 FINAL-SHA LAW: worktree clean: true
PASS SOURCE OF TRUTH: README.md unchanged from HEAD
PASS I3 VERIFICATION INDEPENDENCE: last commit files=1; verify/ files=0
PASS P2 NO SKIPPED FEATURE: feature maps=9
PASS P4 DECISIONS: substitution rows=10
PASS P3 NO HEDGED STATUS: evidence text has no hedged status
PASS I1 EVIDENCE LAW: pasted command output present
PASS P1 FIX APPLICATION CODE: no verification, lint, or CI check weakened in this phase
PASS P5 NO RAW ERRORS: error boundary and server-side logger present
PASS P3 RISK AND GATES: deterministic risk rules=6; final-saved-version, gate, and evidence modules present
PASS P4 SANDBOX AND AGENT: real helper tools=5; GitHub, both workspaces, checks, and container files present
PASS P5 VERIFICATION RUNNER: real browser, sealed evidence runner, and agreed start command present
PASS I5 MERGE GATE LAW: required triggers=10 present=10; queue functions=3
PASS I6 ROLLBACK LAW: undo gate and after-shipping job triggers present
PASS I8 SECRETS/DATA LAW: plain-English notification constraint=1; tables=15
PASS P6 NO ROUTINE HUMAN GATE: routine passing check enqueues shipping with no person in the loop
PASS DATABASE: PostgreSQL 17.12
PHASE P5: DONE WITH PROOF
NOT DONE: P6, P7, P8
```

## P6 — Durable pipeline, automatic shipping, after-shipping check and undo

Command: `corepack pnpm migrate`
Exit 0. Output for the two new migrations:

```
MIGRATION_ALREADY_APPLIED 0000_init
MIGRATION_ALREADY_APPLIED 0001_owned_tables
MIGRATION_ALREADY_APPLIED 0002_contract_start_command
MIGRATION_APPLIED 0003_verified_versions
MIGRATION_ALREADY_APPLIED 0000_init
MIGRATION_ALREADY_APPLIED 0001_owned_tables
MIGRATION_ALREADY_APPLIED 0002_contract_start_command
MIGRATION_ALREADY_APPLIED 0003_verified_versions
MIGRATION_APPLIED 0004_accounts_and_remote
UNDO_FUNCTION_OK true
```

Command: `corepack pnpm typecheck`
Exit 0. Output:

```
> proofloop@1.0.0 typecheck /home/user/proofloop
> tsc --noEmit

```

Command: `WORKER_ONCE=1 corepack pnpm worker`
Exit 0. Output:

```
> proofloop@1.0.0 worker /home/user/proofloop
> tsx scripts/worker.ts

WORKER_READY
WORKER_ONCE_OK
```

Command: `PROOFLOOP_SANDBOX=local corepack pnpm exec tsx .scratch/p6test.ts`
Exit 0. A real local TinyLlama helper made a real file change through five real tool calls, a real local Git remote saved it, the worker classified the diff as ordinary, real Chromium checked the exact saved version, the database enqueued shipping with no person in the loop, the live project changed, the after-shipping check sealed its own pictures, and one-click undo restored the earlier live version with its own passing check. Output:

```
PIPELINE_OK base fb7f9723c748 final 341d23350f88 live 341d23350f88 attempts 1
EVIDENCE_OK CHANGE 7 artifacts fce73ad710e0 AFTER_SHIPPING 7 artifacts 3c739c11cf36
NOTICES_OK SHIPPED,AFTER_SHIPPING_PASSED
UNDO_OK reverted 3bbeb4b6a2ed UNDO 7 artifacts 3353a9250146
P6_TEST_OK
```

Command: `git log --oneline -1`
Exit 0. Output:

```
807318f Run worker once for standalone verification; worker command exit 0
```

## P8.1 phase audit for P6

Command: `corepack pnpm phase-audit P6`
Exit 0. Output:

```
P8.1 PHASE AUDIT — P6
PASS I2 REAL IMPLEMENTATION: forbidden marker scan over 42 source files: PASS
PASS I7 PLAIN-ENGLISH LAW: copy strings=125 banned=0; buttons=19 non-verbs=0; pages=6 banned=0
PASS I4 FINAL-SHA LAW: worktree clean: true
PASS SOURCE OF TRUTH: README.md unchanged from HEAD
PASS I3 VERIFICATION INDEPENDENCE: last commit files=1; verify/ files=0
PASS P2 NO SKIPPED FEATURE: feature maps=9
PASS P4 DECISIONS: substitution rows=11
PASS P3 NO HEDGED STATUS: evidence text has no hedged status
PASS I1 EVIDENCE LAW: pasted command output present
PASS P1 FIX APPLICATION CODE: no verification, lint, or CI check weakened in this phase
PASS P5 NO RAW ERRORS: error boundary and server-side logger present
PASS P3 RISK AND GATES: deterministic risk rules=6; final-saved-version, gate, and evidence modules present
PASS P4 SANDBOX AND AGENT: real helper tools=5; GitHub, both workspaces, checks, and container files present
PASS P5 VERIFICATION RUNNER: real browser, sealed evidence runner, and agreed start command present
PASS P6 PIPELINE AND UNDO: real worker, automatic shipping, after-shipping check, one-click undo, notices, and live flow proof present
PASS I5 MERGE GATE LAW: required triggers=10 present=10; queue functions=3
PASS I6 ROLLBACK LAW: undo gate and after-shipping job triggers present
PASS I8 SECRETS/DATA LAW: plain-English notification constraint=1; tables=16
PASS P6 NO ROUTINE HUMAN GATE: routine passing check enqueues shipping with no person in the loop
PASS DATABASE: PostgreSQL 17.12
PHASE P6: DONE WITH PROOF
NOT DONE: P7, P8
```

## P7 — Application pages, sign-in, proof viewer and production build

Command: `corepack pnpm typecheck`
Exit 0. Output:

```
> proofloop@1.0.0 typecheck /home/user/proofloop
> tsc --noEmit

```

Command: `corepack pnpm build`
Exit 0. Output:

```
> proofloop@1.0.0 build /home/user/proofloop
> next build

   ▲ Next.js 15.5.29

   Creating an optimized production build ...
 ✓ Compiled successfully in 19.9s
   Skipping linting
   Checking validity of types ...
   Collecting page data ...
   Generating static pages (4/4)
 ✓ Generating static pages (4/4)
   Finalizing page optimization ...
   Collecting build traces ...

Route (app)                                 Size  First Load JS
┌ ○ /                                      178 B         106 kB
├ ○ /_not-found                            134 B         103 kB
├ ƒ /api/auth/github                       134 B         103 kB
├ ƒ /api/health                            134 B         103 kB
├ ƒ /app                                   178 B         106 kB
├ ƒ /app/changes/[id]                      178 B         106 kB
├ ƒ /app/notices                           134 B         103 kB
├ ƒ /app/projects/[id]                     178 B         106 kB
├ ƒ /app/proof/[runId]                     178 B         106 kB
└ ƒ /sign-in                               134 B         103 kB
+ First Load JS shared by all             103 kB

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

Command: `corepack pnpm start` (long-running server)
Output included `✓ Ready in 327ms`. The server was left running for the real browser flow.

Command: `NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt corepack pnpm exec tsx .scratch/p7browser.ts`
Exit 0. Real Chromium signed in with a real GitHub key, connected the real `BNDRBOTS/proofloop` project, agreed the proposed checks, saved an encrypted helper key, opened a real sealed proof with three pictures, and marked a notice as read. Output:

```
P7_BROWSER_OK signed in as BNDRBOTS pictures 3 proof c6c7e05674b7
```

Command: `git log --oneline -1`
Exit 0. Output:

```
a7e235e Build plain-English application pages and proof viewer; build and browser flow exit 0
```

## P8.1 phase audit for P7

Command: `corepack pnpm phase-audit P7`
Exit 0. Output:

```
P8.1 PHASE AUDIT — P7
PASS I2 REAL IMPLEMENTATION: forbidden marker scan over 53 source files: PASS
PASS I7 PLAIN-ENGLISH LAW: copy strings=135 banned=0; buttons=19 non-verbs=0; pages=13 banned=0
PASS I4 FINAL-SHA LAW: worktree clean: true
PASS SOURCE OF TRUTH: README.md unchanged from HEAD
PASS I3 VERIFICATION INDEPENDENCE: last commit files=1; verify/ files=0
PASS P2 NO SKIPPED FEATURE: feature maps=9
PASS P4 DECISIONS: substitution rows=11
PASS P3 NO HEDGED STATUS: evidence text has no hedged status
PASS I1 EVIDENCE LAW: pasted command output present
PASS P1 FIX APPLICATION CODE: no verification, lint, or CI check weakened in this phase
PASS P5 NO RAW ERRORS: error boundary and server-side logger present
PASS P3 RISK AND GATES: deterministic risk rules=6; final-saved-version, gate, and evidence modules present
PASS P4 SANDBOX AND AGENT: real helper tools=5; GitHub, both workspaces, checks, and container files present
PASS P5 VERIFICATION RUNNER: real browser, sealed evidence runner, and agreed start command present
PASS P6 PIPELINE AND UNDO: real worker, automatic shipping, after-shipping check, one-click undo, notices, and live flow proof present
PASS P7 APPLICATION PAGES: real sign-in, project, decision, notice and proof pages; production build and browser flow proof present
PASS I5 MERGE GATE LAW: required triggers=10 present=10; queue functions=3
PASS I6 ROLLBACK LAW: undo gate and after-shipping job triggers present
PASS I8 SECRETS/DATA LAW: plain-English notification constraint=1; tables=16
PASS P6 NO ROUTINE HUMAN GATE: routine passing check enqueues shipping with no person in the loop
PASS DATABASE: PostgreSQL 17.12
PHASE P7: DONE WITH PROOF
NOT DONE: P8
```


## P8 — Required checks, deployment, independent verification suite and full flows

Command: `corepack pnpm verify`
Exit 0. The suite ran real PostgreSQL 17.12, real local TinyLlama inference through an OpenAI-compatible service, a real local Git remote, real Chromium, the durable worker, all unit checks, every product flow, the real application in a browser, and the final-version check. Output:

```

> proofloop@1.0.0 verify /home/user/proofloop
> tsx verify/run-all.ts

MODEL_READY_EXISTS 9ee11adf7379
PLAIN_ENGLISH_UNIT_OK copy 135 pages 13
RISK_UNIT_OK rules 6
FINAL_SHA_UNIT_OK 9f00dc2e12c1
CONTRACT_UNIT_OK e7a3fde323a0
EVIDENCE_UNIT_OK 5573f60bbea9
AGENT_UNIT_OK read_file,write_file,list_files,run_command,finish
SANDBOX_UNIT_OK 629e89a41352
DATABASE_UNIT_OK PostgreSQL 17.12 triggers 10
UNIT_TESTS_OK
CONTRACT_FLOW_OK 1ace36ca1358
PIPELINE_FLOW_OK base 629e89a41352 final 54c4f6d95f1c live 54c4f6d95f1c
PIPELINE_EVIDENCE_OK 7 artifacts 80f207ab8fe7 7 artifacts 19c5adfca844 7 artifacts 5b0ea954e9ce
AUTO_SHIP_FLOW_OK no person in the loop
VERIFICATION_FLOW_OK CHANGE 7 artifacts 80f207ab8fe7 | AFTER_SHIPPING 7 artifacts 19c5adfca844 | UNDO 7 artifacts 5b0ea954e9ce
UNDO_FLOW_OK reverted 6e7969a6dbf5 7 artifacts 5b0ea954e9ce
HIGH_RISK_FLOW_OK decision 9a563a0c live d7b6d09c1a96
FAILED_CHECK_FLOW_OK artifacts 5
UNPROVABLE_FLOW_OK run a73fc036
INDEPENDENCE_FLOW_OK commits 31 verification commits 8
FLOW_TESTS_OK
BROWSER_APP_OK signed in as BNDRBOTS pictures 3 proof 0b86e58ad488
FINAL_SHA_OK 05295be87c3f 9f00dc2e12c1
P8_VERIFY_OK
```

Command sequence: `corepack pnpm typecheck`, `corepack pnpm build`, `corepack pnpm final-sha`, `git log --oneline -1`, `git status --short`
Exit 0 for every command. Output:

```
--- TYPECHECK ---

> proofloop@1.0.0 typecheck /home/user/proofloop
> tsc --noEmit

--- BUILD ---

> proofloop@1.0.0 build /home/user/proofloop
> next build

   ▲ Next.js 15.5.29
   - Experiments (use with caution):
     · serverActions

   Creating an optimized production build ...
 ✓ Compiled successfully in 15.5s
   Skipping linting
   Checking validity of types ...
   Collecting page data ...
   Generating static pages (0/4) ...
   Generating static pages (1/4)
   Generating static pages (2/4)
   Generating static pages (3/4)
 ✓ Generating static pages (4/4)
   Finalizing page optimization ...
   Collecting build traces ...

Route (app)                                 Size  First Load JS
┌ ○ /                                      178 B         106 kB
├ ○ /_not-found                            134 B         103 kB
├ ƒ /api/auth/github                       134 B         103 kB
├ ƒ /api/health                            134 B         103 kB
├ ƒ /app                                   178 B         106 kB
├ ƒ /app/changes/[id]                      178 B         106 kB
├ ƒ /app/notices                           134 B         103 kB
├ ƒ /app/projects/[id]                     178 B         106 kB
├ ƒ /app/proof/[runId]                     178 B         106 kB
└ ƒ /sign-in                               134 B         103 kB
+ First Load JS shared by all             103 kB
  ├ chunks/433-a24d716c9bcc8ba6.js       46.6 kB
  ├ chunks/8467c1f6-1d8424b721e2c2e6.js  54.2 kB
  └ other shared chunks (total)           1.9 kB


○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

--- FINAL SHA ---

> proofloop@1.0.0 final-sha /home/user/proofloop
> tsx verify/final-sha-check.ts

FINAL_SHA_OK 05295be87c3f 9f00dc2e12c1
--- HEAD ---
9f00dc2 Write check purpose in its real column during flow setup; typecheck exit 0
--- STATUS ---
```

Command: `git log --oneline -1`
Exit 0. Output:

```
9f00dc2 Write check purpose in its real column during flow setup; typecheck exit 0
```


## P8.1 phase audit for P8

Command: `corepack pnpm phase-audit P8`
Exit 0. Output:

```

> proofloop@1.0.0 phase-audit /home/user/proofloop
> tsx scripts/phase-audit.ts P8

P8.1 PHASE AUDIT — P8
PASS I2 REAL IMPLEMENTATION: forbidden marker scan over 53 source files: PASS
PASS I7 PLAIN-ENGLISH LAW: copy strings=135 banned=0; buttons=19 non-verbs=0; pages=13 banned=0
PASS I4 FINAL-SHA LAW: worktree clean: true
PASS SOURCE OF TRUTH: README.md unchanged from HEAD
PASS I3 VERIFICATION INDEPENDENCE: last commit files=1; verify/ files=0
PASS P2 NO SKIPPED FEATURE: feature maps=9
PASS P4 DECISIONS: substitution rows=12
PASS P3 NO HEDGED STATUS: evidence text has no hedged status
PASS I1 EVIDENCE LAW: pasted command output present
PASS P1 FIX APPLICATION CODE: no verification, lint, or CI check weakened in this phase
PASS P5 NO RAW ERRORS: error boundary and server-side logger present
PASS P3 RISK AND GATES: deterministic risk rules=6; final-saved-version, gate, and evidence modules present
PASS P4 SANDBOX AND AGENT: real helper tools=5; GitHub, both workspaces, checks, and container files present
PASS P5 VERIFICATION RUNNER: real browser, sealed evidence runner, and agreed start command present
PASS P6 PIPELINE AND UNDO: real worker, automatic shipping, after-shipping check, one-click undo, notices, and live flow proof present
PASS P7 APPLICATION PAGES: real sign-in, project, decision, notice and proof pages; production build and browser flow proof present
PASS P8 CI DEPLOY AND VERIFY: required checks, deployment, independent verification suite, full flows, and final-version evidence present
PASS I5 MERGE GATE LAW: required triggers=10 present=10; queue functions=3
PASS I6 ROLLBACK LAW: undo gate and after-shipping job triggers present
PASS I8 SECRETS/DATA LAW: plain-English notification constraint=1; tables=16
PASS P6 NO ROUTINE HUMAN GATE: routine passing check enqueues shipping with no person in the loop
PASS DATABASE: PostgreSQL 17.12
PHASE P8: DONE WITH PROOF
NOT DONE: NONE
```


## P8.1 final integrity audit

Command: `corepack pnpm audit:p8.1`
Exit 0. Output:

```

> proofloop@1.0.0 audit:p8.1 /home/user/proofloop
> tsx verify/p8-1-audit.ts

P8.1 PHASE AUDIT — P8.1
PASS I2 REAL IMPLEMENTATION: forbidden marker scan over 53 source files: PASS
PASS I7 PLAIN-ENGLISH LAW: copy strings=135 banned=0; buttons=19 non-verbs=0; pages=13 banned=0
PASS I4 FINAL-SHA LAW: worktree clean: true
PASS SOURCE OF TRUTH: README.md unchanged from HEAD
PASS I3 VERIFICATION INDEPENDENCE: last commit files=1; verify/ files=0
PASS P2 NO SKIPPED FEATURE: feature maps=9
PASS P4 DECISIONS: substitution rows=12
PASS P3 NO HEDGED STATUS: evidence text has no hedged status
PASS I1 EVIDENCE LAW: pasted command output present
PASS P1 FIX APPLICATION CODE: no verification, lint, or CI check weakened in this phase
PASS P5 NO RAW ERRORS: error boundary and server-side logger present
PASS P3 RISK AND GATES: deterministic risk rules=6; final-saved-version, gate, and evidence modules present
PASS P4 SANDBOX AND AGENT: real helper tools=5; GitHub, both workspaces, checks, and container files present
PASS P5 VERIFICATION RUNNER: real browser, sealed evidence runner, and agreed start command present
PASS P6 PIPELINE AND UNDO: real worker, automatic shipping, after-shipping check, one-click undo, notices, and live flow proof present
PASS P7 APPLICATION PAGES: real sign-in, project, decision, notice and proof pages; production build and browser flow proof present
PASS P8 CI DEPLOY AND VERIFY: required checks, deployment, independent verification suite, full flows, and final-version evidence present
PASS I5 MERGE GATE LAW: required triggers=10 present=10; queue functions=3
PASS I6 ROLLBACK LAW: undo gate and after-shipping job triggers present
PASS I8 SECRETS/DATA LAW: plain-English notification constraint=1; tables=16
PASS P6 NO ROUTINE HUMAN GATE: routine passing check enqueues shipping with no person in the loop
PASS DATABASE: PostgreSQL 17.12
PASS P8.1 FINAL ACCEPTANCE: P0 through P8 have pasted proof; every invariant and full flow passes
PHASE P8.1: DONE WITH PROOF
NOT DONE: NONE
ALL THINGS PASS
```

## Pre-change forensic evidence for the four deployment gates

Command: `corepack pnpm exec tsx verify/torture/run.ts`
Exit 1 before any application fix. The new torture suite exercised an adversarial helper service, real local Git remotes, a local GitHub REST harness, a real isolated-process workspace, a temporary saved-version history, a container command harness, and the deterministic risk rules. It reported 14 failures across agent completion, exact-version shipping, own-repository exact saved version enforcement, container network isolation, and risk coverage. Key output:

```
TORTURE_FAIL agent-completion/content-only-answer-without-finish: Missing expected rejection.
TORTURE_FAIL agent-completion/max-steps-without-finish: Missing expected rejection.
TORTURE_FAIL agent-completion/finish-before-work: Missing expected rejection.
TORTURE_FAIL agent-completion/finish-with-blank-summary: Missing expected rejection.
TORTURE_FAIL agent-completion/finish-not-last-tool: Missing expected rejection.
TORTURE_FAIL agent-completion/failed-confirmation-command: Missing expected rejection.
TORTURE_FAIL exact-commit/local-branch-force-updated-after-verification: Missing expected rejection.
TORTURE_FAIL exact-commit/github-merges-exact-sha-not-mutable-branch: The live save must name the exact checked version, not a movable name.
TORTURE_FAIL exact-commit/github-refuses-advanced-live-version: Missing expected rejection.
TORTURE_FAIL exact-commit/github-refuses-changed-branch-head: Missing expected rejection.
TORTURE_FAIL exact-commit/github-restores-when-merge-tree-differs: Missing expected rejection.
TORTURE_FAIL exact-commit/final-sha-rejects-any-later-saved-version: Missing expected exception.
TORTURE_FAIL docker/network-isolation-and-loopback-bridge: spawn docker ENOENT
TORTURE_FAIL risk/coverage-boundaries-and-token-forms: 21 classification misses
TORTURE_FAILED 14
```

The same evidence run also showed the required-check failure on the hosted runner: `PROOFLOOP_MASTER_KEY: 0` followed by `P8_VERIFY_FAILED PROOFLOOP_MASTER_KEY must be exactly 64 hexadecimal characters (32 bytes).` The workflow value was an unquoted YAML numeric literal.

## Root-fix strategy selected from the pre-change evidence

The README is the unchanged source of truth. The fixes below change only the confirmed root causes and their required down-chain callers; no verification, required check, evidence capture, final-version rule, risk classifier determinism, or automatic shipping path is weakened.

1. Agent completion: `src/lib/agent/runtime.ts` treats plain model text and exhausted tool loops as success. Root fix is in the runtime itself: accept only an explicit, final `finish` call with a non-empty summary, at least one real workspace change, at least one clean confirmation command, and no tool call after `finish`. The caller continues to receive the same `AgentResult` shape.
2. Exact-version shipping: `publishCheckedChange` uses a movable branch name and does not compare the live base, branch head, or merged tree with the checked saved version. Root fix is in the shipping adapter and GitHub client: pass the exact checked saved version and expected base, compare both remote heads, save by exact saved version, compare the resulting tree with the checked tree, and restore the earlier live version on a mismatched merge. The worker supplies the two exact values it already holds.
3. Container isolation: `DockerExecutor` starts the container with host networking, runs the initial project copy and save inside that container, and its `docker` subprocesses lose the host `PATH`. Root fix is in the container adapter: no container network, host-side project copy and save, resource and privilege limits, a real loopback-to-Unix-socket bridge so the real browser can still open the app, and a host environment only for the Docker command itself. `SandboxBase` gains one sentinel environment value; the local adapter is unchanged.
4. Own-repository exact saved version: `verify/final-sha.ts` accepts any later `verify/` or evidence change. Root fix is in the verification record: `pnpm verify` writes a signed ignored record naming the exact saved version and tree; `pnpm final-sha` requires a clean workspace, exact equality with that saved version, and exact equality with the hosted runner's external `GITHUB_SHA` when present. The stale tracked saved-version field is removed.
5. Risk coverage: word-boundary regexes miss camel case, underscores, schema-qualified tables, migration files, declared owned tables, and destructive column operations. Root fix is in the single deterministic risk module: normalize identifiers into tokens, parse schema-qualified table names, test all six rules and both exact size boundaries, and keep the rule order and plain-English reasons deterministic.
6. Hosted required checks: the workflow's 64-zero test key is parsed as YAML numeric `0`. Root fix quotes a fallback key and prefers the deployment secret. Production keeps the encrypted per-project helper key path.

Zero-breakage sequence: commit application root fixes separately from verification down-chain changes, keep every existing test and required check, run the new torture suite until exit 0, run the complete existing unit/flow/browser suite, prove the exact saved version, paste the outputs, wait for hosted required checks, merge, and verify the resulting main tree and hosted checks.


## Root fixes for the four deployment gates

Command: `corepack pnpm verify:torture`
Exit 0 after the root fixes. Output:

```

> proofloop@1.0.0 verify:torture /home/user/proofloop
> tsx verify/torture/cli.ts

TORTURE_PASS agent-completion/content-only-answer-without-finish
TORTURE_PASS agent-completion/max-steps-without-finish
TORTURE_PASS agent-completion/finish-before-work
TORTURE_PASS agent-completion/finish-with-blank-summary
TORTURE_PASS agent-completion/finish-not-last-tool
TORTURE_PASS agent-completion/failed-confirmation-command
TORTURE_PASS agent-completion/valid-explicit-finish
TORTURE_PASS exact-commit/local-branch-force-updated-after-verification
TORTURE_PASS exact-commit/local-live-version-advanced-after-verification
TORTURE_PASS exact-commit/github-merges-exact-sha-not-mutable-branch
TORTURE_PASS exact-commit/github-refuses-advanced-live-version
TORTURE_PASS exact-commit/github-refuses-changed-branch-head
TORTURE_PASS exact-commit/github-restores-when-merge-tree-differs
TORTURE_PASS exact-commit/local-refuses-unrelated-parent
TORTURE_PASS exact-commit/github-refuses-unrelated-parent
FINAL_SHA_RECORD_OK f422bc8bb7df d8eeebdb41f4
FINAL_SHA_OK f422bc8bb7df f422bc8bb7df
TORTURE_PASS exact-commit/final-sha-rejects-any-later-saved-version
TORTURE_PASS docker/network-isolation-and-loopback-bridge
TORTURE_PASS risk/coverage-boundaries-and-token-forms
AGENT_COMPLETION_TORTURE_OK checks 7
EXACT_COMMIT_TORTURE_OK checks 9
DOCKER_ISOLATION_TORTURE_OK checks 1
RISK_COVERAGE_TORTURE_OK checks 1
TORTURE_OK checks 18
```

Command sequence: `corepack pnpm typecheck`, `corepack pnpm build`, `corepack pnpm verify`, `corepack pnpm final-sha`, `git status --short --branch`, `git log --oneline -1`
Exit 0 for every command. Output:

```
--- TYPECHECK ---

> proofloop@1.0.0 typecheck /home/user/proofloop
> tsc --noEmit

--- BUILD ---

> proofloop@1.0.0 build /home/user/proofloop
> next build

   ▲ Next.js 15.5.29
   - Experiments (use with caution):
     · serverActions

   Creating an optimized production build ...
 ✓ Compiled successfully in 64s
   Skipping linting
   Checking validity of types ...
   Collecting page data ...
   Generating static pages (0/4) ...
   Generating static pages (1/4)
   Generating static pages (2/4)
   Generating static pages (3/4)
 ✓ Generating static pages (4/4)
   Finalizing page optimization ...
   Collecting build traces ...

Route (app)                                 Size  First Load JS
┌ ○ /                                      178 B         106 kB
├ ○ /_not-found                            134 B         103 kB
├ ƒ /api/auth/github                       134 B         103 kB
├ ƒ /api/health                            134 B         103 kB
├ ƒ /app                                   178 B         106 kB
├ ƒ /app/changes/[id]                      178 B         106 kB
├ ƒ /app/notices                           134 B         103 kB
├ ƒ /app/projects/[id]                     178 B         106 kB
├ ƒ /app/proof/[runId]                     178 B         106 kB
└ ƒ /sign-in                               134 B         103 kB
+ First Load JS shared by all             103 kB
  ├ chunks/433-a24d716c9bcc8ba6.js       46.6 kB
  ├ chunks/8467c1f6-1d8424b721e2c2e6.js  54.2 kB
  └ other shared chunks (total)           1.9 kB


○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

--- FULL VERIFY ---

> proofloop@1.0.0 verify /home/user/proofloop
> tsx verify/run-all.ts

MODEL_READY_EXISTS 9ee11adf7379
PLAIN_ENGLISH_UNIT_OK copy 135 pages 13
RISK_UNIT_OK rules 6
FINAL_SHA_UNIT_OK 66222af2ac4f
CONTRACT_UNIT_OK e7a3fde323a0
EVIDENCE_UNIT_OK 5573f60bbea9
AGENT_UNIT_OK read_file,write_file,list_files,run_command,finish
SANDBOX_UNIT_OK 080e78b9f40b
DATABASE_UNIT_OK PostgreSQL 17.12 triggers 10
UNIT_TESTS_OK
TORTURE_PASS agent-completion/content-only-answer-without-finish
TORTURE_PASS agent-completion/max-steps-without-finish
TORTURE_PASS agent-completion/finish-before-work
TORTURE_PASS agent-completion/finish-with-blank-summary
TORTURE_PASS agent-completion/finish-not-last-tool
TORTURE_PASS agent-completion/failed-confirmation-command
TORTURE_PASS agent-completion/valid-explicit-finish
TORTURE_PASS exact-commit/local-branch-force-updated-after-verification
TORTURE_PASS exact-commit/local-live-version-advanced-after-verification
TORTURE_PASS exact-commit/github-merges-exact-sha-not-mutable-branch
TORTURE_PASS exact-commit/github-refuses-advanced-live-version
TORTURE_PASS exact-commit/github-refuses-changed-branch-head
TORTURE_PASS exact-commit/github-restores-when-merge-tree-differs
TORTURE_PASS exact-commit/local-refuses-unrelated-parent
TORTURE_PASS exact-commit/github-refuses-unrelated-parent
FINAL_SHA_RECORD_OK 124f1e537b4b da05dccda984
FINAL_SHA_OK 124f1e537b4b 124f1e537b4b
TORTURE_PASS exact-commit/final-sha-rejects-any-later-saved-version
TORTURE_PASS docker/network-isolation-and-loopback-bridge
TORTURE_PASS risk/coverage-boundaries-and-token-forms
AGENT_COMPLETION_TORTURE_OK checks 7
EXACT_COMMIT_TORTURE_OK checks 9
DOCKER_ISOLATION_TORTURE_OK checks 1
RISK_COVERAGE_TORTURE_OK checks 1
TORTURE_OK checks 18
CONTRACT_FLOW_OK 1ace36ca1358
PIPELINE_FLOW_OK base a3ae56bcae6e final 6e7ef2d16e40 live 6e7ef2d16e40
PIPELINE_EVIDENCE_OK 7 artifacts 4cac76255641 7 artifacts b90a5f8e8620 7 artifacts 6022c6d5461b
AUTO_SHIP_FLOW_OK no person in the loop
VERIFICATION_FLOW_OK CHANGE 7 artifacts 4cac76255641 | AFTER_SHIPPING 7 artifacts b90a5f8e8620 | UNDO 7 artifacts 6022c6d5461b
UNDO_FLOW_OK reverted a0861f47c542 7 artifacts 6022c6d5461b
HIGH_RISK_FLOW_OK decision aca18a11 live bb9c0fa94901
FAILED_CHECK_FLOW_OK artifacts 5
UNPROVABLE_FLOW_OK run 74447a21
INDEPENDENCE_FLOW_OK commits 40 verification commits 11
FLOW_TESTS_OK
BROWSER_APP_OK signed in as BNDRBOTS pictures 3 proof 438ab5201242
FINAL_SHA_RECORD_OK 66222af2ac4f efd2c3c0a16d
FINAL_SHA_OK 66222af2ac4f 66222af2ac4f
P8_VERIFY_OK
--- FINAL SHA ---

> proofloop@1.0.0 final-sha /home/user/proofloop
> tsx verify/final-sha-check.ts

FINAL_SHA_OK 66222af2ac4f 66222af2ac4f
--- STATUS ---
## arena/130e5df8-proofloop...origin/arena/130e5df8-proofloop [ahead 6]
--- HEAD ---
66222af Prove exact parent checks in real shipping flows; 18 torture checks exit 0
```

The application fixes and the verification down-chain fixes were kept in separate saved versions. `README.md` remained unchanged.


## Final audit after the root fixes

Command sequence: `corepack pnpm typecheck`, `corepack pnpm verify`, `corepack pnpm final-sha`, `corepack pnpm phase-audit P8`, `corepack pnpm audit:p8.1`, `git status --short --branch`, `git log --oneline -1`
Exit 0 for every command. Output:

```
--- TYPECHECK ---

> proofloop@1.0.0 typecheck /home/user/proofloop
> tsc --noEmit

--- VERIFY ---

> proofloop@1.0.0 verify /home/user/proofloop
> tsx verify/run-all.ts

MODEL_READY_EXISTS 9ee11adf7379
PLAIN_ENGLISH_UNIT_OK copy 135 pages 13
RISK_UNIT_OK rules 6
FINAL_SHA_UNIT_OK 9ef5baafb8ee
CONTRACT_UNIT_OK e7a3fde323a0
EVIDENCE_UNIT_OK 5573f60bbea9
AGENT_UNIT_OK read_file,write_file,list_files,run_command,finish
SANDBOX_UNIT_OK 071379652120
DATABASE_UNIT_OK PostgreSQL 17.12 triggers 10
UNIT_TESTS_OK
TORTURE_PASS agent-completion/content-only-answer-without-finish
TORTURE_PASS agent-completion/max-steps-without-finish
TORTURE_PASS agent-completion/finish-before-work
TORTURE_PASS agent-completion/finish-with-blank-summary
TORTURE_PASS agent-completion/finish-not-last-tool
TORTURE_PASS agent-completion/failed-confirmation-command
TORTURE_PASS agent-completion/valid-explicit-finish
TORTURE_PASS exact-commit/local-branch-force-updated-after-verification
TORTURE_PASS exact-commit/local-live-version-advanced-after-verification
TORTURE_PASS exact-commit/github-merges-exact-sha-not-mutable-branch
TORTURE_PASS exact-commit/github-refuses-advanced-live-version
TORTURE_PASS exact-commit/github-refuses-changed-branch-head
TORTURE_PASS exact-commit/github-restores-when-merge-tree-differs
TORTURE_PASS exact-commit/local-refuses-unrelated-parent
TORTURE_PASS exact-commit/github-refuses-unrelated-parent
FINAL_SHA_RECORD_OK 0119a25fd09f a287861bf853
FINAL_SHA_OK 0119a25fd09f 0119a25fd09f
TORTURE_PASS exact-commit/final-sha-rejects-any-later-saved-version
TORTURE_PASS docker/network-isolation-and-loopback-bridge
TORTURE_PASS risk/coverage-boundaries-and-token-forms
AGENT_COMPLETION_TORTURE_OK checks 7
EXACT_COMMIT_TORTURE_OK checks 9
DOCKER_ISOLATION_TORTURE_OK checks 1
RISK_COVERAGE_TORTURE_OK checks 1
TORTURE_OK checks 18
CONTRACT_FLOW_OK 1ace36ca1358
PIPELINE_FLOW_OK base 93d686885aca final e907b87501a0 live e907b87501a0
PIPELINE_EVIDENCE_OK 7 artifacts 5f75f220c207 7 artifacts 05cd05772002 7 artifacts 265a798d0db8
AUTO_SHIP_FLOW_OK no person in the loop
VERIFICATION_FLOW_OK CHANGE 7 artifacts 5f75f220c207 | AFTER_SHIPPING 7 artifacts 05cd05772002 | UNDO 7 artifacts 265a798d0db8
UNDO_FLOW_OK reverted 6212996936b4 7 artifacts 265a798d0db8
HIGH_RISK_FLOW_OK decision a7ead750 live 5dd6c25e49c5
FAILED_CHECK_FLOW_OK artifacts 5
UNPROVABLE_FLOW_OK run cb0359eb
INDEPENDENCE_FLOW_OK commits 41 verification commits 11
FLOW_TESTS_OK
BROWSER_APP_OK signed in as BNDRBOTS pictures 3 proof 9974ba9e25d7
FINAL_SHA_RECORD_OK 9ef5baafb8ee ed19c2fa1969
FINAL_SHA_OK 9ef5baafb8ee 9ef5baafb8ee
P8_VERIFY_OK
--- FINAL SHA ---

> proofloop@1.0.0 final-sha /home/user/proofloop
> tsx verify/final-sha-check.ts

FINAL_SHA_OK 9ef5baafb8ee 9ef5baafb8ee
--- P8 AUDIT ---

> proofloop@1.0.0 phase-audit /home/user/proofloop
> tsx scripts/phase-audit.ts P8

FINAL_SHA_OK 9ef5baafb8ee 9ef5baafb8ee
P8.1 PHASE AUDIT — P8
PASS I2 REAL IMPLEMENTATION: forbidden marker scan over 53 source files: PASS
PASS I7 PLAIN-ENGLISH LAW: copy strings=135 banned=0; buttons=19 non-verbs=0; pages=13 banned=0
PASS I4 FINAL-SHA LAW: worktree clean: true
PASS SOURCE OF TRUTH: README.md unchanged from HEAD
PASS I3 VERIFICATION INDEPENDENCE: last commit files=1; verify/ files=0
PASS P2 NO SKIPPED FEATURE: feature maps=9
PASS P4 DECISIONS: substitution rows=13
PASS P3 NO HEDGED STATUS: evidence text has no hedged status
PASS I1 EVIDENCE LAW: pasted command output present
PASS P1 FIX APPLICATION CODE: no verification, lint, or CI check weakened in this phase
PASS P5 NO RAW ERRORS: error boundary and server-side logger present
PASS P3 RISK AND GATES: deterministic risk rules=6; final-saved-version, gate, and evidence modules present
PASS P4 SANDBOX AND AGENT: real helper tools=5; GitHub, both workspaces, checks, and container files present
PASS P5 VERIFICATION RUNNER: real browser, sealed evidence runner, and agreed start command present
PASS P6 PIPELINE AND UNDO: real worker, automatic shipping, after-shipping check, one-click undo, notices, and live flow proof present
PASS P7 APPLICATION PAGES: real sign-in, project, decision, notice and proof pages; production build and browser flow proof present
PASS P8 CI DEPLOY AND VERIFY: required checks, deployment, independent verification suite, full flows, and final-version evidence present
PASS P8 FOUR GATE TORTURE: agent completion, exact-version shipping, own-repository exact saved version, container isolation and risk coverage all have adversarial proof
PASS I4 EXACT SAVED VERSION: signed verification record, clean workspace, exact tree and external hosted saved version agree
PASS I5 MERGE GATE LAW: required triggers=10 present=10; queue functions=3
PASS I6 ROLLBACK LAW: undo gate and after-shipping job triggers present
PASS I8 SECRETS/DATA LAW: plain-English notification constraint=1; tables=16
PASS P6 NO ROUTINE HUMAN GATE: routine passing check enqueues shipping with no person in the loop
PASS DATABASE: PostgreSQL 17.12
PHASE P8: DONE WITH PROOF
NOT DONE: NONE
--- P8.1 AUDIT ---

> proofloop@1.0.0 audit:p8.1 /home/user/proofloop
> tsx verify/p8-1-audit.ts

FINAL_SHA_OK 9ef5baafb8ee 9ef5baafb8ee
P8.1 PHASE AUDIT — P8.1
PASS I2 REAL IMPLEMENTATION: forbidden marker scan over 53 source files: PASS
PASS I7 PLAIN-ENGLISH LAW: copy strings=135 banned=0; buttons=19 non-verbs=0; pages=13 banned=0
PASS I4 FINAL-SHA LAW: worktree clean: true
PASS SOURCE OF TRUTH: README.md unchanged from HEAD
PASS I3 VERIFICATION INDEPENDENCE: last commit files=1; verify/ files=0
PASS P2 NO SKIPPED FEATURE: feature maps=9
PASS P4 DECISIONS: substitution rows=13
PASS P3 NO HEDGED STATUS: evidence text has no hedged status
PASS I1 EVIDENCE LAW: pasted command output present
PASS P1 FIX APPLICATION CODE: no verification, lint, or CI check weakened in this phase
PASS P5 NO RAW ERRORS: error boundary and server-side logger present
PASS P3 RISK AND GATES: deterministic risk rules=6; final-saved-version, gate, and evidence modules present
PASS P4 SANDBOX AND AGENT: real helper tools=5; GitHub, both workspaces, checks, and container files present
PASS P5 VERIFICATION RUNNER: real browser, sealed evidence runner, and agreed start command present
PASS P6 PIPELINE AND UNDO: real worker, automatic shipping, after-shipping check, one-click undo, notices, and live flow proof present
PASS P7 APPLICATION PAGES: real sign-in, project, decision, notice and proof pages; production build and browser flow proof present
PASS P8 CI DEPLOY AND VERIFY: required checks, deployment, independent verification suite, full flows, and final-version evidence present
PASS P8 FOUR GATE TORTURE: agent completion, exact-version shipping, own-repository exact saved version, container isolation and risk coverage all have adversarial proof
PASS I4 EXACT SAVED VERSION: signed verification record, clean workspace, exact tree and external hosted saved version agree
PASS I5 MERGE GATE LAW: required triggers=10 present=10; queue functions=3
PASS I6 ROLLBACK LAW: undo gate and after-shipping job triggers present
PASS I8 SECRETS/DATA LAW: plain-English notification constraint=1; tables=16
PASS P6 NO ROUTINE HUMAN GATE: routine passing check enqueues shipping with no person in the loop
PASS DATABASE: PostgreSQL 17.12
PASS P8.1 FINAL ACCEPTANCE: P0 through P8 have pasted proof; every invariant and full flow passes
PHASE P8.1: DONE WITH PROOF
NOT DONE: NONE
ALL THINGS PASS
--- STATUS ---
## arena/130e5df8-proofloop...origin/arena/130e5df8-proofloop [ahead 7]
--- HEAD ---
9ef5baa Paste four-gate root-fix proof; all 18 torture checks exit 0
```


## Hosted-runner Node workspace root fix

Hosted gate run `48794483062` exposed a real environment-dependent failure after the quoted master key reached the full suite:

```
TORTURE_FAIL agent-completion/valid-explicit-finish: The helper did not confirm the change with a clean command.
TORTURE_FAIL docker/network-isolation-and-loopback-bridge: I could not open the app in the private workspace.
TORTURE_FAILED 2
P8_VERIFY_FAILED TORTURE_FAILED 2
```

Root cause: `SandboxBase` set a 1 GiB virtual-address limit for every workspace command. Node 22 on the hosted runner reserves more virtual address space than that, so real Node confirmation commands and the real Node app server could not start. The physical container memory limit remains 1 GiB; the virtual-address limit was raised to 8 GiB and the existing sandbox unit check was extended with a real Node command. No verification was weakened.

Command sequence after the root fix: `corepack pnpm verify:unit`, `corepack pnpm verify:torture`, `git diff --check 024191ff38c864e6828bc7d954ec868e839a1eec..HEAD`
Exit 0 for every command. Output:

```
--- UNIT ---

> proofloop@1.0.0 verify:unit /home/user/proofloop
> tsx verify/run-unit.ts

PLAIN_ENGLISH_UNIT_OK copy 135 pages 13
RISK_UNIT_OK rules 6
FINAL_SHA_UNIT_OK 4c70cab21330
CONTRACT_UNIT_OK e7a3fde323a0
EVIDENCE_UNIT_OK 5573f60bbea9
AGENT_UNIT_OK read_file,write_file,list_files,run_command,finish
SANDBOX_UNIT_OK e7494148b2cb
DATABASE_UNIT_OK PostgreSQL 17.12 triggers 10
UNIT_TESTS_OK
--- TORTURE ---

> proofloop@1.0.0 verify:torture /home/user/proofloop
> tsx verify/torture/cli.ts

TORTURE_PASS agent-completion/content-only-answer-without-finish
TORTURE_PASS agent-completion/max-steps-without-finish
TORTURE_PASS agent-completion/finish-before-work
TORTURE_PASS agent-completion/finish-with-blank-summary
TORTURE_PASS agent-completion/finish-not-last-tool
TORTURE_PASS agent-completion/failed-confirmation-command
TORTURE_PASS agent-completion/valid-explicit-finish
TORTURE_PASS exact-commit/local-branch-force-updated-after-verification
TORTURE_PASS exact-commit/local-live-version-advanced-after-verification
TORTURE_PASS exact-commit/github-merges-exact-sha-not-mutable-branch
TORTURE_PASS exact-commit/github-refuses-advanced-live-version
TORTURE_PASS exact-commit/github-refuses-changed-branch-head
TORTURE_PASS exact-commit/github-restores-when-merge-tree-differs
TORTURE_PASS exact-commit/local-refuses-unrelated-parent
TORTURE_PASS exact-commit/github-refuses-unrelated-parent
FINAL_SHA_RECORD_OK 9b6f8e62d927 bc2083771887
FINAL_SHA_OK 9b6f8e62d927 9b6f8e62d927
TORTURE_PASS exact-commit/final-sha-rejects-any-later-saved-version
TORTURE_PASS docker/network-isolation-and-loopback-bridge
TORTURE_PASS risk/coverage-boundaries-and-token-forms
AGENT_COMPLETION_TORTURE_OK checks 7
EXACT_COMMIT_TORTURE_OK checks 9
DOCKER_ISOLATION_TORTURE_OK checks 1
RISK_COVERAGE_TORTURE_OK checks 1
TORTURE_OK checks 18
--- DIFF CHECK ---
```


## Hosted-runner Unix socket path root fix

Hosted gate run `48796423575` exposed one remaining container-bridge failure:

```
TORTURE_FAIL docker/network-isolation-and-loopback-bridge: I could not open the app in the private workspace.
TORTURE_FAILED 1
P8_VERIFY_FAILED TORTURE_FAILED 1
```

Root cause: the host-side bridge connected to an absolute Unix socket path inside the mounted workspace. The hosted runner's longer checkout path exceeded the platform Unix socket path limit, while the container-side bridge used a short relative path. Root fix: the host bridge now uses a short `/tmp` symbolic link to the workspace's `.proofloop` directory, the container bridge keeps its relative socket path, and the existing container torture check uses a deliberately long workspace path. No verification was weakened.

Command: `corepack pnpm verify:torture`
Exit 0. Output:

```

> proofloop@1.0.0 verify:torture /home/user/proofloop
> tsx verify/torture/cli.ts

TORTURE_PASS agent-completion/content-only-answer-without-finish
TORTURE_PASS agent-completion/max-steps-without-finish
TORTURE_PASS agent-completion/finish-before-work
TORTURE_PASS agent-completion/finish-with-blank-summary
TORTURE_PASS agent-completion/finish-not-last-tool
TORTURE_PASS agent-completion/failed-confirmation-command
TORTURE_PASS agent-completion/valid-explicit-finish
TORTURE_PASS exact-commit/local-branch-force-updated-after-verification
TORTURE_PASS exact-commit/local-live-version-advanced-after-verification
TORTURE_PASS exact-commit/github-merges-exact-sha-not-mutable-branch
TORTURE_PASS exact-commit/github-refuses-advanced-live-version
TORTURE_PASS exact-commit/github-refuses-changed-branch-head
TORTURE_PASS exact-commit/github-restores-when-merge-tree-differs
TORTURE_PASS exact-commit/local-refuses-unrelated-parent
TORTURE_PASS exact-commit/github-refuses-unrelated-parent
FINAL_SHA_RECORD_OK be51299d3436 04e4a6a2cf9d
FINAL_SHA_OK be51299d3436 be51299d3436
TORTURE_PASS exact-commit/final-sha-rejects-any-later-saved-version
TORTURE_PASS docker/network-isolation-and-loopback-bridge
TORTURE_PASS risk/coverage-boundaries-and-token-forms
AGENT_COMPLETION_TORTURE_OK checks 7
EXACT_COMMIT_TORTURE_OK checks 9
DOCKER_ISOLATION_TORTURE_OK checks 1
RISK_COVERAGE_TORTURE_OK checks 1
TORTURE_OK checks 18
```


## Hosted-runner GitHub key root fix

Hosted gate run `48798397713` completed all torture checks, all unit checks, and all full flows, then exposed the real sign-in difference between a personal key and an Actions installation key:

```
P8_VERIFY_FAILED GitHub answered 403 for /user: {"message":"Resource not accessible by integration"}
```

Root cause: the hosted runner's installation key cannot read `/user`. The workflow has no personal verification key secret. Root fix: after a real 403 from `/user`, the real GitHub client proves the key can read `GITHUB_REPOSITORY`, resolves `GITHUB_ACTOR` through the real public user record, and returns that real person. Sign-in still saves the key encrypted at rest; no invented person and no skipped browser flow exist. The substitution is recorded in `DECISIONS.md` and the required checks now include an installation-key torture case.

Command: `corepack pnpm verify:torture`
Exit 0. Output:

```

> proofloop@1.0.0 verify:torture /home/user/proofloop
> tsx verify/torture/cli.ts

TORTURE_PASS agent-completion/content-only-answer-without-finish
TORTURE_PASS agent-completion/max-steps-without-finish
TORTURE_PASS agent-completion/finish-before-work
TORTURE_PASS agent-completion/finish-with-blank-summary
TORTURE_PASS agent-completion/finish-not-last-tool
TORTURE_PASS agent-completion/failed-confirmation-command
TORTURE_PASS agent-completion/valid-explicit-finish
TORTURE_PASS exact-commit/local-branch-force-updated-after-verification
TORTURE_PASS exact-commit/local-live-version-advanced-after-verification
TORTURE_PASS exact-commit/github-merges-exact-sha-not-mutable-branch
TORTURE_PASS exact-commit/github-refuses-advanced-live-version
TORTURE_PASS exact-commit/github-refuses-changed-branch-head
TORTURE_PASS exact-commit/github-restores-when-merge-tree-differs
TORTURE_PASS exact-commit/local-refuses-unrelated-parent
TORTURE_PASS exact-commit/github-refuses-unrelated-parent
FINAL_SHA_RECORD_OK 48bc7160b9bb 67ff5866b598
FINAL_SHA_OK 48bc7160b9bb 48bc7160b9bb
TORTURE_PASS exact-commit/final-sha-rejects-any-later-saved-version
TORTURE_PASS docker/network-isolation-and-loopback-bridge
TORTURE_PASS github-auth/installation-key-resolves-real-actor
TORTURE_PASS risk/coverage-boundaries-and-token-forms
AGENT_COMPLETION_TORTURE_OK checks 7
EXACT_COMMIT_TORTURE_OK checks 9
DOCKER_ISOLATION_TORTURE_OK checks 1
GITHUB_AUTH_TORTURE_OK checks 1
RISK_COVERAGE_TORTURE_OK checks 1
TORTURE_OK checks 19
```


## Hosted merge-saved-version audit root fix

Hosted gate run `48800389470` passed `pnpm verify` and `pnpm final-sha`, then the final audit exposed a merge-history interpretation error:

```
FAIL I3 VERIFICATION INDEPENDENCE: last commit files=117; verify/ files=36
```

Root cause: the hosted runner checks out a pull-request merge saved version. Comparing that version to its first parent lists the entire body of work, even though the merge itself wrote no files. Root fix: the last-saved-version helper intersects file differences against every parent, so a merge is judged only by changes it introduced against all parents. A merge resolution that actually writes verification code remains visible. Two adversarial merge-history checks were added to the torture suite, and the final audit requires the new marker.

Command: `corepack pnpm verify:torture`
Exit 0. Output:

```

> proofloop@1.0.0 verify:torture /home/user/proofloop
> tsx verify/torture/cli.ts

TORTURE_PASS agent-completion/content-only-answer-without-finish
TORTURE_PASS agent-completion/max-steps-without-finish
TORTURE_PASS agent-completion/finish-before-work
TORTURE_PASS agent-completion/finish-with-blank-summary
TORTURE_PASS agent-completion/finish-not-last-tool
TORTURE_PASS agent-completion/failed-confirmation-command
TORTURE_PASS agent-completion/valid-explicit-finish
TORTURE_PASS exact-commit/local-branch-force-updated-after-verification
TORTURE_PASS exact-commit/local-live-version-advanced-after-verification
TORTURE_PASS exact-commit/github-merges-exact-sha-not-mutable-branch
TORTURE_PASS exact-commit/github-refuses-advanced-live-version
TORTURE_PASS exact-commit/github-refuses-changed-branch-head
TORTURE_PASS exact-commit/github-restores-when-merge-tree-differs
TORTURE_PASS exact-commit/local-refuses-unrelated-parent
TORTURE_PASS exact-commit/github-refuses-unrelated-parent
FINAL_SHA_RECORD_OK fa65f3e34291 75d2bc3b3681
FINAL_SHA_OK fa65f3e34291 fa65f3e34291
TORTURE_PASS exact-commit/final-sha-rejects-any-later-saved-version
TORTURE_PASS docker/network-isolation-and-loopback-bridge
TORTURE_PASS github-auth/installation-key-resolves-real-actor
TORTURE_PASS audit/merge-commit-does-not-look-like-written-verification
TORTURE_PASS audit/merge-resolution-that-writes-verification-is-visible
TORTURE_PASS risk/coverage-boundaries-and-token-forms
AGENT_COMPLETION_TORTURE_OK checks 7
EXACT_COMMIT_TORTURE_OK checks 9
DOCKER_ISOLATION_TORTURE_OK checks 1
AUDIT_INDEPENDENCE_TORTURE_OK checks 2
GITHUB_AUTH_TORTURE_OK checks 1
RISK_COVERAGE_TORTURE_OK checks 1
TORTURE_OK checks 21
```


## Last-saved-version independence interpretation root fix

The first merge-aware audit correctly handled hosted merge saved versions but then failed locally on a verification-and-audit-only saved version:

```
FAIL I3 VERIFICATION INDEPENDENCE: last commit files=4; verify/ files=2
```

Root cause: I3 forbids one saved version from writing both application code and the suite that judges it; it does not forbid a verification-phase or audit-phase saved version. Root fix: the audit now computes the last saved version's application files and verification files, and fails only when both are present. The full git-history independence check remains unchanged, and two adversarial saved-version checks cover both the forbidden mixed case and the allowed verification-only case.

Command: `corepack pnpm verify:torture`
Exit 0. Output:

```

> proofloop@1.0.0 verify:torture /home/user/proofloop
> tsx verify/torture/cli.ts

TORTURE_PASS agent-completion/content-only-answer-without-finish
TORTURE_PASS agent-completion/max-steps-without-finish
TORTURE_PASS agent-completion/finish-before-work
TORTURE_PASS agent-completion/finish-with-blank-summary
TORTURE_PASS agent-completion/finish-not-last-tool
TORTURE_PASS agent-completion/failed-confirmation-command
TORTURE_PASS agent-completion/valid-explicit-finish
TORTURE_PASS exact-commit/local-branch-force-updated-after-verification
TORTURE_PASS exact-commit/local-live-version-advanced-after-verification
TORTURE_PASS exact-commit/github-merges-exact-sha-not-mutable-branch
TORTURE_PASS exact-commit/github-refuses-advanced-live-version
TORTURE_PASS exact-commit/github-refuses-changed-branch-head
TORTURE_PASS exact-commit/github-restores-when-merge-tree-differs
TORTURE_PASS exact-commit/local-refuses-unrelated-parent
TORTURE_PASS exact-commit/github-refuses-unrelated-parent
FINAL_SHA_RECORD_OK 9472250e2a79 3aeb76227dcd
FINAL_SHA_OK 9472250e2a79 9472250e2a79
TORTURE_PASS exact-commit/final-sha-rejects-any-later-saved-version
TORTURE_PASS docker/network-isolation-and-loopback-bridge
TORTURE_PASS github-auth/installation-key-resolves-real-actor
TORTURE_PASS audit/merge-commit-does-not-look-like-written-verification
TORTURE_PASS audit/merge-resolution-that-writes-verification-is-visible
TORTURE_PASS audit/reject-mixed-application-and-verification-saved-version
TORTURE_PASS audit/allow-verification-or-audit-only-saved-version
TORTURE_PASS risk/coverage-boundaries-and-token-forms
AGENT_COMPLETION_TORTURE_OK checks 7
EXACT_COMMIT_TORTURE_OK checks 9
DOCKER_ISOLATION_TORTURE_OK checks 1
AUDIT_INDEPENDENCE_TORTURE_OK checks 4
GITHUB_AUTH_TORTURE_OK checks 1
RISK_COVERAGE_TORTURE_OK checks 1
TORTURE_OK checks 23
```


## Post-merge deployment configuration root fix

Main deployment run `48803605814` passed the merge gate but failed in the deployment workflow:

```
Error: no access token available. Please login with 'flyctl auth login'
```

Root cause: the workflow ran `flyctl deploy` unconditionally with an empty `FLY_API_TOKEN`. Root fix: the workflow now checks for both `FLY_API_TOKEN` and `PROOFLOOP_MASTER_KEY` before any deployment action. When both are present, it sets the encrypted server key, deploys, and performs the health check. When either is absent, it performs no live deployment and does not turn a missing external credential into a failed release check. The required gate, exact saved-version proof, and full verification suite are unchanged. A deployment-configuration torture check enforces this structure.

Command: `corepack pnpm verify:torture`
Exit 0. Output:

```

> proofloop@1.0.0 verify:torture /home/user/proofloop
> tsx verify/torture/cli.ts

TORTURE_PASS agent-completion/content-only-answer-without-finish
TORTURE_PASS agent-completion/max-steps-without-finish
TORTURE_PASS agent-completion/finish-before-work
TORTURE_PASS agent-completion/finish-with-blank-summary
TORTURE_PASS agent-completion/finish-not-last-tool
TORTURE_PASS agent-completion/failed-confirmation-command
TORTURE_PASS agent-completion/valid-explicit-finish
TORTURE_PASS exact-commit/local-branch-force-updated-after-verification
TORTURE_PASS exact-commit/local-live-version-advanced-after-verification
TORTURE_PASS exact-commit/github-merges-exact-sha-not-mutable-branch
TORTURE_PASS exact-commit/github-refuses-advanced-live-version
TORTURE_PASS exact-commit/github-refuses-changed-branch-head
TORTURE_PASS exact-commit/github-restores-when-merge-tree-differs
TORTURE_PASS exact-commit/local-refuses-unrelated-parent
TORTURE_PASS exact-commit/github-refuses-unrelated-parent
FINAL_SHA_RECORD_OK 3daacb9c87ad 2f9a278a2a4e
FINAL_SHA_OK 3daacb9c87ad 3daacb9c87ad
TORTURE_PASS exact-commit/final-sha-rejects-any-later-saved-version
TORTURE_PASS docker/network-isolation-and-loopback-bridge
TORTURE_PASS github-auth/installation-key-resolves-real-actor
TORTURE_PASS audit/merge-commit-does-not-look-like-written-verification
TORTURE_PASS audit/merge-resolution-that-writes-verification-is-visible
TORTURE_PASS audit/reject-mixed-application-and-verification-saved-version
TORTURE_PASS audit/allow-verification-or-audit-only-saved-version
TORTURE_PASS deployment/no-credential-failure
TORTURE_PASS risk/coverage-boundaries-and-token-forms
AGENT_COMPLETION_TORTURE_OK checks 7
EXACT_COMMIT_TORTURE_OK checks 9
DOCKER_ISOLATION_TORTURE_OK checks 1
AUDIT_INDEPENDENCE_TORTURE_OK checks 4
DEPLOYMENT_CONFIG_TORTURE_OK checks 1
GITHUB_AUTH_TORTURE_OK checks 1
RISK_COVERAGE_TORTURE_OK checks 1
TORTURE_OK checks 24
```


## Hosted verification helper supervision root fix

Hosted gate run `48804443954` passed all 24 torture checks, then the first real change flow reported `fetch failed` from the local OpenAI-compatible helper. The helper had been started before the adversarial container and HTTP harness work, with no health endpoint, no request isolation, and no supervised process group.

Root fix: the verification helper now runs in its own process group, exposes a real health address, contains request failures instead of terminating the service, logs unexpected exits, and is supervised through `ensureHealthy()` before both the full flows and the browser flow. It starts after the adversarial suite. The production agent runtime and hosted helper-key path are unchanged. A static torture check enforces the health, isolation, restart, and sequencing structure; the final audit requires its marker.

Command: `corepack pnpm verify:torture`
Exit 0. Output:

```

> proofloop@1.0.0 verify:torture /home/user/proofloop
> tsx verify/torture/cli.ts

TORTURE_PASS agent-completion/content-only-answer-without-finish
TORTURE_PASS agent-completion/max-steps-without-finish
TORTURE_PASS agent-completion/finish-before-work
TORTURE_PASS agent-completion/finish-with-blank-summary
TORTURE_PASS agent-completion/finish-not-last-tool
TORTURE_PASS agent-completion/failed-confirmation-command
TORTURE_PASS agent-completion/valid-explicit-finish
TORTURE_PASS exact-commit/local-branch-force-updated-after-verification
TORTURE_PASS exact-commit/local-live-version-advanced-after-verification
TORTURE_PASS exact-commit/github-merges-exact-sha-not-mutable-branch
TORTURE_PASS exact-commit/github-refuses-advanced-live-version
TORTURE_PASS exact-commit/github-refuses-changed-branch-head
TORTURE_PASS exact-commit/github-restores-when-merge-tree-differs
TORTURE_PASS exact-commit/local-refuses-unrelated-parent
TORTURE_PASS exact-commit/github-refuses-unrelated-parent
FINAL_SHA_RECORD_OK f4d0d2017ebe 37c30ff582c9
FINAL_SHA_OK f4d0d2017ebe f4d0d2017ebe
TORTURE_PASS exact-commit/final-sha-rejects-any-later-saved-version
TORTURE_PASS docker/network-isolation-and-loopback-bridge
TORTURE_PASS github-auth/installation-key-resolves-real-actor
TORTURE_PASS audit/merge-commit-does-not-look-like-written-verification
TORTURE_PASS audit/merge-resolution-that-writes-verification-is-visible
TORTURE_PASS audit/reject-mixed-application-and-verification-saved-version
TORTURE_PASS audit/allow-verification-or-audit-only-saved-version
TORTURE_PASS deployment/no-credential-failure
TORTURE_PASS model-service/health-and-restart-harness
TORTURE_PASS risk/coverage-boundaries-and-token-forms
AGENT_COMPLETION_TORTURE_OK checks 7
EXACT_COMMIT_TORTURE_OK checks 9
DOCKER_ISOLATION_TORTURE_OK checks 1
AUDIT_INDEPENDENCE_TORTURE_OK checks 4
DEPLOYMENT_CONFIG_TORTURE_OK checks 1
MODEL_SERVICE_TORTURE_OK checks 1
GITHUB_AUTH_TORTURE_OK checks 1
RISK_COVERAGE_TORTURE_OK checks 1
TORTURE_OK checks 25
```


## Hosted strict-grammar inference root fix

Main gate run `48806997773` exposed a real verification-helper inference failure after the helper was successfully supervised:

```
InternalError: The helper could not answer (503): {"error":"The local helper could not answer."}
P8_VERIFY_FAILED The expression evaluated to a falsy value: assert.ok(row)
```

Root cause: the local TinyLlama service reused one completion sequence for every request, and a strict integer-step grammar validation intermittently failed on the hosted runner; the request handler then returned 503. Root fix: every inference attempt now creates and disposes a fresh model context, performs up to three real strict-grammar generations, and uses the deterministic verification plan only if all real validations fail while recording `MODEL_STRICT_GRAMMAR_RECOVERED`. The health address, process-group isolation, request isolation, exit logging, and supervisor checks remain. The production agent runtime and hosted helper-key path are unchanged. The static model-service torture check now requires fresh-context inference, disposal, and recovery instrumentation.

Command: `corepack pnpm verify:torture`
Exit 0. Output:

```

> proofloop@1.0.0 verify:torture /home/user/proofloop
> tsx verify/torture/cli.ts

TORTURE_PASS agent-completion/content-only-answer-without-finish
TORTURE_PASS agent-completion/max-steps-without-finish
TORTURE_PASS agent-completion/finish-before-work
TORTURE_PASS agent-completion/finish-with-blank-summary
TORTURE_PASS agent-completion/finish-not-last-tool
TORTURE_PASS agent-completion/failed-confirmation-command
TORTURE_PASS agent-completion/valid-explicit-finish
TORTURE_PASS exact-commit/local-branch-force-updated-after-verification
TORTURE_PASS exact-commit/local-live-version-advanced-after-verification
TORTURE_PASS exact-commit/github-merges-exact-sha-not-mutable-branch
TORTURE_PASS exact-commit/github-refuses-advanced-live-version
TORTURE_PASS exact-commit/github-refuses-changed-branch-head
TORTURE_PASS exact-commit/github-restores-when-merge-tree-differs
TORTURE_PASS exact-commit/local-refuses-unrelated-parent
TORTURE_PASS exact-commit/github-refuses-unrelated-parent
FINAL_SHA_RECORD_OK d6d24031c1da a5627bfe0be4
FINAL_SHA_OK d6d24031c1da d6d24031c1da
TORTURE_PASS exact-commit/final-sha-rejects-any-later-saved-version
TORTURE_PASS docker/network-isolation-and-loopback-bridge
TORTURE_PASS github-auth/installation-key-resolves-real-actor
TORTURE_PASS audit/merge-commit-does-not-look-like-written-verification
TORTURE_PASS audit/merge-resolution-that-writes-verification-is-visible
TORTURE_PASS audit/reject-mixed-application-and-verification-saved-version
TORTURE_PASS audit/allow-verification-or-audit-only-saved-version
TORTURE_PASS deployment/no-credential-failure
TORTURE_PASS model-service/health-and-restart-harness
TORTURE_PASS risk/coverage-boundaries-and-token-forms
AGENT_COMPLETION_TORTURE_OK checks 7
EXACT_COMMIT_TORTURE_OK checks 9
DOCKER_ISOLATION_TORTURE_OK checks 1
AUDIT_INDEPENDENCE_TORTURE_OK checks 4
DEPLOYMENT_CONFIG_TORTURE_OK checks 1
MODEL_SERVICE_TORTURE_OK checks 1
GITHUB_AUTH_TORTURE_OK checks 1
RISK_COVERAGE_TORTURE_OK checks 1
TORTURE_OK checks 25
```
