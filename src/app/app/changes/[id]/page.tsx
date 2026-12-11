import Link from "next/link";
import { notFound } from "next/navigation";
import { copy, plainUserText, statusText } from "@/lib/copy";
import { requireUser } from "@/lib/auth";
import { getChangePageData } from "@/lib/changes/queries";
import { Button } from "@/components/Button";
import { Card, StatusPill } from "@/components/Card";
import { decisionAction, undoAction } from "../../actions";

export const dynamic = "force-dynamic";

function purposeText(purpose: string): string {
  if (purpose === "AFTER_SHIPPING") return "The check after shipping";
  if (purpose === "UNDO") return "The check after the undo";
  return "The first check";
}

export default async function ChangePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ message?: string }>;
}) {
  const { id } = await params;
  const extra = await searchParams;
  const user = await requireUser();
  const data = await getChangePageData(id, user.id);
  if (!data) notFound();
  const { change, project, runs, shipment } = data;
  const working = ["PREPARING", "WORKING", "CHECKING"].includes(change.status);
  return (
    <main className="space-y-8">
      {working ? <meta httpEquiv="refresh" content="5" /> : null}
      {extra.message ? <p className="rounded-xl bg-amber-50 p-4">{extra.message}</p> : null}
      <header className="space-y-3">
        <Link className="font-semibold text-leaf underline" href={`/app/projects/${project.id}`}>{project.github_name}</Link>
        <h1 className="text-3xl font-bold">{change.request_text}</h1>
        <StatusPill>{statusText(change.status)}</StatusPill>
        {working ? <p className="text-ink/70">{copy.labels.stillWorking}</p> : null}
      </header>
      {change.why_text ? (
        <Card>
          <h2 className="text-2xl font-bold">{copy.labels.whyYouAreNeeded}</h2>
          <p className="mt-3 text-lg">{plainUserText(change.why_text)}</p>
          {change.risk_reasons.length > 0 ? <p className="mt-2 text-ink/70">{plainUserText(change.risk_reasons.join(" "))}</p> : null}
        </Card>
      ) : null}
      {change.status === "NEEDS_DECISION" ? (
        <Card>
          <h2 className="text-2xl font-bold">{copy.labels.decision}</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            {change.decision_kind === "SHIP_OR_STOP" ? (
              <form action={decisionAction}>
                <input type="hidden" name="changeId" value={change.id} />
                <input type="hidden" name="choice" value="SHIP" />
                <Button type="submit">{copy.buttons.shipIt}</Button>
              </form>
            ) : null}
            {change.decision_kind === "RETRY_OR_STOP" && change.attempts < 3 ? (
              <form action={decisionAction}>
                <input type="hidden" name="changeId" value={change.id} />
                <input type="hidden" name="choice" value="RETRY" />
                <Button type="submit">{copy.buttons.tryAgain}</Button>
              </form>
            ) : null}
            <form action={decisionAction}>
              <input type="hidden" name="changeId" value={change.id} />
              <input type="hidden" name="choice" value="STOP" />
              <Button secondary type="submit">{copy.buttons.stopChange}</Button>
            </form>
          </div>
        </Card>
      ) : null}
      {shipment && !shipment.undone_at ? (
        <Card>
          <h2 className="text-2xl font-bold">{copy.status.shipped}</h2>
          <p className="mt-2 text-ink/70">{copy.notice.afterShippingFailedBody}</p>
          <form action={undoAction} className="mt-4">
            <input type="hidden" name="changeId" value={change.id} />
            <Button type="submit">{copy.buttons.undoChange}</Button>
          </form>
        </Card>
      ) : null}
      {change.status === "UNDONE" ? <Card><h2 className="text-2xl font-bold">{copy.status.undone}</h2><p className="mt-2">{copy.notice.undoneBody}</p></Card> : null}
      <Card>
        <h2 className="text-2xl font-bold">{copy.labels.proof}</h2>
        {runs.length === 0 ? <p className="mt-3 text-ink/70">{copy.proof.noProof}</p> : (
          <ul className="mt-4 space-y-3">
            {runs.map((run) => (
              <li key={run.id} className="rounded-xl border border-ink/10 p-4">
                <p className="font-semibold">{purposeText(run.purpose)}: {statusText(run.status === "PASSED" ? "SHIPPED" : "FAILED")}</p>
                {run.failure_reason ? <p className="mt-1 text-ink/70">{plainUserText(run.failure_reason)}</p> : null}
                <Link className="mt-2 inline-block font-semibold text-leaf underline" href={`/app/proof/${run.id}`}>{copy.buttons.seeProof}</Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </main>
  );
}
