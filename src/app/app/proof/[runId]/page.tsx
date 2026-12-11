import Link from "next/link";
import { notFound } from "next/navigation";
import { copy, plainUserText } from "@/lib/copy";
import { requireUser } from "@/lib/auth";
import { getProofPageData } from "@/lib/changes/queries";
import { Card, StatusPill } from "@/components/Card";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function purposeText(purpose: string): string {
  if (purpose === "AFTER_SHIPPING") return "The check after shipping";
  if (purpose === "UNDO") return "The check after the undo";
  return "The first check";
}

export default async function ProofPage({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  const user = await requireUser();
  const data = await getProofPageData(runId, user.id);
  if (!data) notFound();
  const { run, artifacts, changeId, purpose, status, failureReason } = data;
  const pictures = artifacts.filter((artifact) => artifact.kind === "SCREENSHOT");
  const notes = artifacts.filter((artifact) => artifact.kind === "NOTE" || artifact.kind === "LOG" || artifact.kind === "NETWORK");
  const passed = status === "PASSED";
  return (
    <main className="space-y-6">
      <header className="space-y-3">
        <Link className="font-semibold text-leaf underline" href={`/app/changes/${changeId}`}>{copy.buttons.goBack}</Link>
        <h1 className="text-3xl font-bold">{copy.proof.title}</h1>
        <p className="text-lg text-ink/70">{copy.proof.intro}</p>
        <StatusPill>{purposeText(purpose)}</StatusPill>
      </header>
      <Card>
        <h2 className="text-2xl font-bold">{copy.labels.result}</h2>
        <p className="mt-2 text-lg">{passed ? copy.labels.everythingPassed : copy.labels.somethingFailed}</p>
        {failureReason ? <p className="mt-2">{plainUserText(failureReason)}</p> : null}
        <p className="mt-2 text-sm text-ink/65">{copy.labels.proofNumber}: {run.id.slice(-12)}</p>
        {run.manifestHash ? <p className="mt-1 text-sm text-ink/65">{copy.labels.proofNumber}: {run.manifestHash.slice(0, 16)}</p> : null}
      </Card>
      <Card>
        <h2 className="text-2xl font-bold">{copy.labels.picturesFromTheCheck}</h2>
        {pictures.length === 0 ? <p className="mt-3">{copy.labels.noPicturesYet}</p> : (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {pictures.map((picture) => (
              <figure key={picture.id} className="overflow-hidden rounded-xl border border-ink/10">
                <img className="w-full" alt={copy.labels.picture} src={`data:${picture.mimeType};base64,${picture.content.toString("base64")}`} />
                <figcaption className="p-3 text-sm text-ink/70">{picture.name}</figcaption>
              </figure>
            ))}
          </div>
        )}
      </Card>
      <Card>
        <h2 className="text-2xl font-bold">{copy.labels.whatWeSaw}</h2>
        <div className="mt-4 space-y-4">
          <div>
            <h3 className="font-semibold">{copy.labels.pagesWeOpened}</h3>
            <p className="text-ink/70">{plainUserText(JSON.stringify(run.pagesOpened))}</p>
          </div>
          <div>
            <h3 className="font-semibold">{copy.labels.pagesAndActivity}</h3>
            <p className="text-ink/70">{plainUserText(JSON.stringify({ pages: run.pagesOpened.length, activity: run.networkActivity.length }))}</p>
          </div>
          <div>
            <h3 className="font-semibold">{copy.labels.checkOutput}</h3>
            <p className="whitespace-pre-wrap text-ink/70">{plainUserText(run.commandOutput ?? copy.proof.noProof)}</p>
          </div>
          {notes.map((note) => (
            <div key={note.id}>
              <h3 className="font-semibold">{note.name}</h3>
              <p className="whitespace-pre-wrap text-ink/70">{plainUserText(note.content.toString("utf8").slice(0, 4000))}</p>
            </div>
          ))}
        </div>
      </Card>
    </main>
  );
}
