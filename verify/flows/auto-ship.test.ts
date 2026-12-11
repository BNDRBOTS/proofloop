import assert from "node:assert/strict";
import { pool } from "../../src/lib/db/client";

export async function runAutoShipFlow(): Promise<void> {
  const shipment = await pool.query<{ risk: string; decision: string | null }>(
    `SELECT c.risk_level AS risk, s.decision_id AS decision FROM shipments s JOIN changes c ON c.id = s.change_id
      WHERE c.risk_level = 'ROUTINE' ORDER BY s.shipped_at DESC LIMIT 1`,
  );
  assert.equal(shipment.rows[0]?.risk, "ROUTINE");
  assert.equal(shipment.rows[0]?.decision, null);
  const job = await pool.query<{ status: string }>("SELECT status FROM jobs WHERE type = 'AUTO_SHIP' ORDER BY created_at DESC LIMIT 1");
  assert.equal(job.rows[0]?.status, "DONE");
  console.log("AUTO_SHIP_FLOW_OK", "no person in the loop");
}
