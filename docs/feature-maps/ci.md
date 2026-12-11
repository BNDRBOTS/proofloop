# Feature map: CI and release gates

Purpose: ProofLoop's own repository obeys the same final-version rule it imposes on its users.

Files: `.github/workflows/proofloop-gate.yml`, `.github/workflows/deploy.yml`, `verify/final-sha-check.ts`, `verify/integrity/*`, `fly.toml`, `Dockerfile`, `docker-compose.yml`.

Flows:
1. PostgreSQL 17 service starts; migrations run; the app is built; the whole verification suite runs.
2. Every check must exit 0 on the checked-out saved version; evidence carries that exact version.
3. The final-version check compares the evidence version to `git rev-parse HEAD` and refuses a dirty workspace.
4. Proof, logs and audit output are uploaded; deployment runs migrations and a health check afterwards.

Invariants: I1, I3, I4, I5, P1, P2. Verification: `pnpm verify`, `pnpm final-sha`, `pnpm audit:p8.1`.
