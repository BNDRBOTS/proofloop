import { copy } from "@/lib/copy";
import { requireUser } from "@/lib/auth";
import { listNoticesForUser } from "@/lib/changes/queries";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { markNoticeReadAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function NoticesPage() {
  const user = await requireUser();
  const notices = await listNoticesForUser(user.id);
  return (
    <main className="space-y-6">
      <h1 className="text-3xl font-bold">{copy.labels.notices}</h1>
      {notices.length === 0 ? <Card><p>{copy.labels.noNotices}</p></Card> : notices.map((notice) => (
        <Card key={notice.id}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold">{notice.title}</h2>
              <p className="mt-2 text-lg">{notice.body}</p>
            </div>
            {!notice.read_at ? (
              <form action={markNoticeReadAction}>
                <input type="hidden" name="noticeId" value={notice.id} />
                <Button secondary type="submit">{copy.buttons.markAsRead}</Button>
              </form>
            ) : null}
          </div>
        </Card>
      ))}
    </main>
  );
}
