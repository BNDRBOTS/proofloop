import { pool } from "../db/client";
import { newId } from "../crypto";
import { copy, fill, plainUserText } from "../copy";
import { activeContract } from "../contract";
import type { ChangeRow } from "./types";

export type NoticeKind =
  | "SHIPPED" | "NEEDS_DECISION" | "CHECKS_PROPOSED" | "AFTER_SHIPPING_FAILED"
  | "AFTER_SHIPPING_PASSED" | "UNDONE" | "STOPPED" | "COULD_NOT_FINISH";

/** Durable, plain-English notices. All person-supplied wording is cleaned before storage. */
export async function createNotification(input: {
  userId: string;
  change?: ChangeRow | null;
  kind: NoticeKind;
  bodyOverride?: string;
}): Promise<void> {
  let title: string = copy.notice.couldNotFinishTitle;
  let body: string = copy.notice.couldNotFinishBody;
  const change = input.change ?? null;
  if (change) {
    const contract = await activeContract(change.project_id);
    const request = plainUserText(change.request_text);
    const checks = contract?.contract.summary ?? "the agreed checks";
    switch (input.kind) {
      case "SHIPPED":
        title = copy.notice.shippedTitle;
        body = fill(copy.notice.shippedBody, { request, checks });
        break;
      case "NEEDS_DECISION":
        title = copy.notice.needsDecisionTitle;
        body = fill(copy.notice.needsDecisionBody, { why: change.why_text ?? input.bodyOverride ?? copy.why.cannotProve });
        break;
      case "AFTER_SHIPPING_FAILED":
        title = copy.notice.afterShippingFailedTitle;
        body = copy.notice.afterShippingFailedBody;
        break;
      case "AFTER_SHIPPING_PASSED":
        title = copy.notice.afterShippingPassedTitle;
        body = copy.notice.afterShippingPassedBody;
        break;
      case "UNDONE":
        title = copy.notice.undoneTitle;
        body = copy.notice.undoneBody;
        break;
      case "STOPPED":
        title = copy.notice.stoppedTitle;
        body = copy.notice.stoppedBody;
        break;
      case "COULD_NOT_FINISH":
        body = input.bodyOverride ?? copy.notice.couldNotFinishBody;
        break;
      default:
        break;
    }
  } else {
    if (input.kind === "CHECKS_PROPOSED") {
      title = copy.notice.checksTitle;
      body = fill(copy.notice.checksBody, { summary: "I will open your project, take pictures and keep notes." });
    } else if (input.bodyOverride) {
      body = input.bodyOverride;
    }
  }
  title = plainUserText(title);
  body = plainUserText(body);
  await pool.query(
    `INSERT INTO notifications (id, user_id, change_id, title, body, kind)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [newId("ntf"), input.userId, change?.id ?? null, title, body, input.kind],
  );
}
