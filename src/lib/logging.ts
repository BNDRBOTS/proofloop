import { referenceId } from "./errors";

/** Structured server-side log line. Never returned to a browser. */
export function serverLog(event: string, details: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ at: new Date().toISOString(), event, ref: referenceId(), ...details }));
}
