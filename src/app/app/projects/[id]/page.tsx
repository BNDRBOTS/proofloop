import Link from "next/link";
import { notFound } from "next/navigation";
import { copy, plainUserText, statusText } from "@/lib/copy";
import { requireUser } from "@/lib/auth";
import { getProjectPageData } from "@/lib/changes/queries";
import type { ContractStep } from "@/lib/contract";
import { Button } from "@/components/Button";
import { Card, StatusPill } from "@/components/Card";
import { agreeChecksAction, requestChangeAction, saveHelperAction } from "../../actions";

export const dynamic = "force-dynamic";

export default async function ProjectPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ message?: string }>;
}) {
  const { id } = await params;
  const extra = await searchParams;
  const user = await requireUser();
  const data = await getProjectPageData(id, user.id);
  if (!data) notFound();
  const { project, contract } = data;
  const steps = (contract?.steps ?? []) as ContractStep[];
  const commands = (contract?.commands ?? []) as string[];
  return (
    <main className="space-y-8">
      {extra.message ? <p className="rounded-xl bg-amber-50 p-4">{extra.message}</p> : null}
      <header>
        <h1 className="text-3xl font-bold">{project.github_name}</h1>
        <p className="mt-2 text-ink/70">{copy.labels.yourProjects}</p>
      </header>
      <Card>
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-2xl font-bold">{copy.labels.checksWeWillUse}</h2>
          <StatusPill>{contract?.status === "PROPOSED" ? copy.status.needs_contract : copy.labels.checksReady}</StatusPill>
        </div>
        {!contract ? <p className="mt-3">{copy.labels.noChecksYet}</p> : (
          <div className="mt-4 space-y-4">
            <p className="text-lg">{plainUserText(contract.summary)}</p>
            <ul className="space-y-3">
              {steps.map((step) => (
                <li key={step.id} className="rounded-xl border border-ink/10 p-4">
                  <p><span className="font-semibold">{copy.labels.whatIWillOpen}:</span> {plainUserText(step.page)}</p>
                  <p><span className="font-semibold">{copy.labels.whatIWillDo}:</span> {plainUserText(step.action)}</p>
                  <p><span className="font-semibold">{copy.labels.whatIWillLookFor}:</span> {plainUserText(step.expect)}</p>
                  <p>{step.picture ? copy.labels.picture : copy.labels.noPicturesYet}</p>
                </li>
              ))}
            </ul>
            {commands.length > 0 ? <p className="text-ink/70">{plainUserText(commands.join(" "))}</p> : null}
            {contract.status === "PROPOSED" ? (
              <form action={agreeChecksAction}>
                <input type="hidden" name="projectId" value={project.id} />
                <input type="hidden" name="contractId" value={contract.id} />
                <Button type="submit">{copy.buttons.useChecks}</Button>
              </form>
            ) : <p className="font-semibold text-leaf">{copy.labels.checksReady}</p>}
          </div>
        )}
      </Card>
      <Card>
        <h2 className="text-2xl font-bold">{copy.labels.saveHelper}</h2>
        <form action={saveHelperAction} className="mt-4 grid gap-4 md:grid-cols-2">
          <input type="hidden" name="projectId" value={project.id} />
          <div>
            <label className="proofloop-label" htmlFor="helperName">{copy.labels.modelName}</label>
            <input className="proofloop-input" id="helperName" name="helperName" defaultValue={project.helper_name ?? ""} required />
          </div>
          <div>
            <label className="proofloop-label" htmlFor="helperBaseUrl">{copy.labels.helperAddress}</label>
            <input className="proofloop-input" id="helperBaseUrl" name="helperBaseUrl" defaultValue={project.helper_base_url ?? ""} required />
          </div>
          <div className="md:col-span-2">
            <label className="proofloop-label" htmlFor="helperKey">{copy.labels.helperKey}</label>
            <input className="proofloop-input" id="helperKey" name="helperKey" type="password" autoComplete="off" required />
          </div>
          <div className="md:col-span-2"><Button type="submit">{copy.buttons.saveDetails}</Button></div>
        </form>
        {project.helper_key_set ? <p className="mt-3 text-ink/70">{copy.labels.helperSaved}</p> : null}
      </Card>
      <Card>
        <h2 className="text-2xl font-bold">{copy.buttons.makeChange}</h2>
        <form action={requestChangeAction} className="mt-4 space-y-4">
          <input type="hidden" name="projectId" value={project.id} />
          <label className="proofloop-label" htmlFor="requestText">{copy.labels.whatToChange}</label>
          <textarea className="proofloop-input min-h-32" id="requestText" name="requestText" required />
          <Button type="submit">{copy.buttons.makeChange}</Button>
        </form>
      </Card>
      <Card>
        <h2 className="text-2xl font-bold">{copy.labels.yourChanges}</h2>
        {data.changes.length === 0 ? <p className="mt-3 text-ink/70">{copy.labels.noChanges}</p> : (
          <ul className="mt-4 space-y-3">
            {data.changes.map((change) => (
              <li key={change.id} className="rounded-xl border border-ink/10 p-4">
                <Link className="font-semibold text-leaf underline" href={`/app/changes/${change.id}`}>{change.request_text}</Link>
                <p className="mt-1 text-sm text-ink/70">{statusText(change.status)}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </main>
  );
}
