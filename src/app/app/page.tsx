import Link from "next/link";
import { copy, statusText } from "@/lib/copy";
import { requireUser } from "@/lib/auth";
import { listChangesForUser, listNoticesForUser, listProjectsForUser } from "@/lib/changes/queries";
import { Button } from "@/components/Button";
import { Card, StatusPill } from "@/components/Card";
import { connectProjectAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  const user = await requireUser();
  const params = await searchParams;
  const [projects, changes, notices] = await Promise.all([
    listProjectsForUser(user.id), listChangesForUser(user.id), listNoticesForUser(user.id),
  ]);
  const waiting = changes.filter((change) => ["NEEDS_DECISION", "NEEDS_CONTRACT", "NEEDS_HELP", "UNPROVABLE"].includes(change.status));
  return (
    <main className="space-y-8">
      {params.message ? <p className="rounded-xl bg-amber-50 p-4">{params.message}</p> : null}
      <section>
        <h1 className="text-3xl font-bold">{copy.labels.yourProjects}</h1>
        <p className="mt-2 text-lg text-ink/70">{copy.landing.stepTwo}</p>
      </section>
      <Card>
        <h2 className="text-xl font-bold">{copy.buttons.connectProject}</h2>
        <form action={connectProjectAction} className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label className="proofloop-label" htmlFor="owner">{copy.labels.projectOwner}</label>
            <input className="proofloop-input" id="owner" name="owner" required />
          </div>
          <div>
            <label className="proofloop-label" htmlFor="name">{copy.labels.projectName}</label>
            <input className="proofloop-input" id="name" name="name" required />
          </div>
          <div className="md:col-span-2"><Button type="submit">{copy.buttons.connectProject}</Button></div>
        </form>
      </Card>
      <section className="grid gap-4 md:grid-cols-2">
        {projects.length === 0 ? <Card><p>{copy.labels.noProjects}</p></Card> : projects.map((project) => (
          <Card key={project.id}>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-xl font-bold">{project.github_name}</h2>
              <StatusPill>{project.contract_status === "PROPOSED" ? copy.status.needs_contract : copy.labels.checksReady}</StatusPill>
            </div>
            <p className="mt-2 text-ink/70">{project.change_count} changes</p>
            <Link className="mt-4 inline-block font-semibold text-leaf underline" href={`/app/projects/${project.id}`}>
              {copy.buttons.seeProof}
            </Link>
          </Card>
        ))}
      </section>
      <Card>
        <h2 className="text-2xl font-bold">{copy.labels.waitingForYou}</h2>
        {waiting.length === 0 ? <p className="mt-3 text-ink/70">{copy.labels.nothingWaiting}</p> : (
          <ul className="mt-4 space-y-3">
            {waiting.map((change) => (
              <li key={change.id} className="rounded-xl border border-ink/10 p-4">
                <p className="font-semibold">{change.project_name}: {change.request_text}</p>
                <p className="mt-1 text-ink/70">{statusText(change.status)}</p>
                <Link className="mt-2 inline-block font-semibold text-leaf underline" href={`/app/changes/${change.id}`}>{copy.buttons.readProof}</Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <section className="grid gap-6 md:grid-cols-2">
        <Card>
          <h2 className="text-2xl font-bold">{copy.labels.yourChanges}</h2>
          {changes.length === 0 ? <p className="mt-3 text-ink/70">{copy.labels.noChanges}</p> : (
            <ul className="mt-4 space-y-3">
              {changes.slice(0, 8).map((change) => (
                <li key={change.id}>
                  <Link className="font-semibold text-leaf underline" href={`/app/changes/${change.id}`}>{change.request_text}</Link>
                  <p className="text-sm text-ink/65">{statusText(change.status)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="text-2xl font-bold">{copy.labels.notices}</h2>
          {notices.length === 0 ? <p className="mt-3 text-ink/70">{copy.labels.noNotices}</p> : (
            <ul className="mt-4 space-y-3">
              {notices.slice(0, 6).map((notice) => (
                <li key={notice.id}><p className="font-semibold">{notice.title}</p><p className="text-sm text-ink/70">{notice.body}</p></li>
              ))}
            </ul>
          )}
          <Link className="mt-4 inline-block font-semibold text-leaf underline" href="/app/notices">{copy.buttons.readProof}</Link>
        </Card>
      </section>
    </main>
  );
}
