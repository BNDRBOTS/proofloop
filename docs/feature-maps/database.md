# Feature map: database

Purpose: hold every durable fact about people, projects, saved keys, checks, changes, decisions, shipments, notices and jobs in PostgreSQL 17.

Files: `src/lib/db/schema.ts`, `src/lib/db/migrations/0000_init.sql`, `src/lib/db/client.ts`, `src/lib/queue.ts`, `scripts/migrate.ts`, `scripts/standalone-db.ts`.

Flows:
1. `migrate` applies tables, checks, indexes, PL/pgSQL functions and triggers.
2. A new saved version for a change voids every earlier check of that change.
3. A check may be marked passed only with exit code 0, a digest, and at least one recorded picture or note.
4. A shipment may be written only against a passed, unvoided check of the exact saved version; a high-risk change also needs the person's decision for that exact version.
5. A passed routine check enqueues the shipping job in the database itself.
6. Jobs are claimed with `FOR UPDATE SKIP LOCKED`.

Invariants: I4, I5, I6, I8. Verification: `verify/unit/database.test.ts`, `verify/flows/auto-ship.test.ts`.
