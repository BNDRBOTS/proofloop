import { pool } from "./db/client";
import { newId } from "./crypto";

export type JobType =
  | "PREPARE_PROJECT"
  | "DRAFT_CONTRACT"
  | "MAKE_CHANGE"
  | "RUN_VERIFICATION"
  | "AUTO_SHIP"
  | "POST_SHIP_VERIFICATION"
  | "UNDO"
  | "NOTIFY";

export type JobRow = {
  id: string;
  dedupe_key: string;
  type: JobType;
  payload: Record<string, unknown>;
  status: "READY" | "RUNNING" | "DONE" | "FAILED";
  available_at: Date;
  attempts: number;
  locked_at: Date | null;
  locked_by: string | null;
  last_error: string | null;
  created_at: Date;
  completed_at: Date | null;
};

/** Enqueue in the caller's transaction when a transaction client is supplied. */
export async function enqueueJob(
  type: JobType,
  payload: Record<string, unknown>,
  dedupeKey: string,
  executor: { query: (text: string, values?: unknown[]) => Promise<unknown> } = pool,
): Promise<void> {
  await executor.query(
    `INSERT INTO jobs (id, dedupe_key, type, payload)
     VALUES ($1, $2, $3, $4::jsonb)
     ON CONFLICT (dedupe_key) DO NOTHING`,
    [newId("job"), dedupeKey, type, JSON.stringify(payload)],
  );
}

/** Atomic claim with FOR UPDATE SKIP LOCKED: one worker gets each job exactly once. */
export async function claimJob(workerId: string): Promise<JobRow | null> {
  const result = await pool.query<JobRow>("SELECT * FROM proofloop_claim_job($1)", [workerId]);
  return result.rows[0] ?? null;
}

export async function completeJob(jobId: string, workerId: string, failure: string | null): Promise<void> {
  await pool.query("SELECT proofloop_complete_job($1, $2, $3)", [jobId, workerId, failure]);
}

export type JobHandler = (job: JobRow) => Promise<void>;

/** Process every ready job until the queue is empty. Used by the worker and the verification flows. */
export async function drainJobs(workerId: string, handlers: Partial<Record<JobType, JobHandler>>, limit = 100): Promise<number> {
  let processed = 0;
  while (processed < limit) {
    const job = await claimJob(workerId);
    if (!job) break;
    const handler = handlers[job.type];
    if (!handler) {
      await completeJob(job.id, workerId, `No handler for job type ${job.type}`);
      continue;
    }
    try {
      await handler(job);
      await completeJob(job.id, workerId, null);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await completeJob(job.id, workerId, message);
      console.error(JSON.stringify({ at: new Date().toISOString(), event: "job_failed", jobId: job.id, type: job.type, message }));
    }
    processed += 1;
  }
  return processed;
}
