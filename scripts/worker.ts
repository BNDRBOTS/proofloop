import { runWorkerOnce } from "../src/lib/changes/jobs";
import { closeDatabase } from "../src/lib/db/client";
import { logServerError } from "../src/lib/errors";

let running = true;
process.on("SIGTERM", () => { running = false; });
process.on("SIGINT", () => { running = false; });

async function main(): Promise<void> {
  console.log("WORKER_READY");
  if (process.env.WORKER_ONCE === "1") {
    await runWorkerOnce("worker-once");
    await closeDatabase();
    console.log("WORKER_ONCE_OK");
    return;
  }
  while (running) {
    const processed = await runWorkerOnce();
    if (processed === 0) await new Promise((done) => setTimeout(done, 1000));
  }
  await closeDatabase();
  console.log("WORKER_STOPPED");
}

main().catch((error) => {
  logServerError("WORKER", "running the worker", error);
  process.exitCode = 1;
});
