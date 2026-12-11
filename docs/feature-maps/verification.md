# Feature map: checking a change

Purpose: run the agreed checks against the exact saved version, open the app like a real person, take pictures, keep notes, keep the pages that opened, and record everything as proof.

Files: `src/lib/verification/*`, `src/lib/evidence.ts`, `src/lib/db/schema.ts`.

Flows:
1. Confirm the workspace holds the exact saved version being judged.
2. Start the app, wait for it to answer, and open it in a real browser.
3. Walk the agreed steps, assert the words a person should see, take pictures, collect console notes and pages opened.
4. Run the agreed commands and keep their exact output and finish codes.
5. Write every picture and note, hash each one, and write a sealed manifest.
6. A check passes only when the command finished cleanly, every step succeeded, and proof exists.

Invariants: I1, I3, I4. Verification: `verify/flows/verification.test.ts`, `verify/unit/evidence.test.ts`.
