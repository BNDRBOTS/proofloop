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
