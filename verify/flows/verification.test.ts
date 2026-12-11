import assert from "node:assert/strict";
import { pool } from "../../src/lib/db/client";
import { assertSealedRun } from "../harness/fixture";

export async function runVerificationFlow(): Promise<void> {
  const purposes = ["CHANGE", "AFTER_SHIPPING", "UNDO"];
  const details: string[] = [];
  for (const purpose of purposes) {
    const result = await pool.query<{ id: string }>(
      "SELECT id FROM verification_runs WHERE purpose = $1 AND status = 'PASSED' AND exit_code = 0 ORDER BY created_at DESC LIMIT 1", [purpose],
    );
    assert.ok(result.rows[0], `NO_${purpose}_RUN`);
    details.push(`${purpose} ${await assertSealedRun(result.rows[0].id)}`);
  }
  console.log("VERIFICATION_FLOW_OK", details.join(" | "));
}
