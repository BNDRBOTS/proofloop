import { copy, fill } from "./copy";
import { randomBytes } from "node:crypto";

/** Short reference a person can quote; the detail is only ever written server-side. */
export function referenceId(): string {
  return randomBytes(4).toString("hex").toUpperCase();
}

export function logServerError(ref: string, activity: string, error: unknown): void {
  const detail = error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : { value: String(error) };
  // Server-side only. A person sees the reference number, never this detail.
  console.error(JSON.stringify({ at: new Date().toISOString(), ref, activity, ...detail }));
}

export type ErrorKind = "generic" | "saveFailed" | "loadFailed" | "actionFailed" | "notSignedIn";

/** Plain English: what happened, whether anything was lost, what to do next, and a reference. */
export function friendlyError(kind: ErrorKind, activity: string, ref = referenceId()): string {
  if (kind === "notSignedIn") return copy.errors.notSignedIn;
  return fill(copy.errors[kind], { activity, ref });
}

export class UserFacingError extends Error {
  constructor(
    readonly kind: ErrorKind,
    readonly activity: string,
    readonly ref = referenceId(),
  ) {
    super(friendlyError(kind, activity, ref));
    this.name = "UserFacingError";
  }
}

export class InternalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InternalError";
  }
}
