import Link from "next/link";
import { redirect } from "next/navigation";
import { copy } from "@/lib/copy";
import { currentUser } from "@/lib/auth";
import { Button } from "@/components/Button";
import { signOutAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-ink/10 pb-4">
        <Link className="text-xl font-bold" href="/app">{copy.brand}</Link>
        <nav className="flex flex-wrap items-center gap-4 text-sm font-semibold text-leaf">
          <Link href="/app">{copy.labels.yourProjects}</Link>
          <Link href="/app/notices">{copy.labels.notices}</Link>
        </nav>
        <div className="flex items-center gap-3 text-sm text-ink/70">
          <span>{copy.labels.signedInAs} {user.githubLogin}</span>
          <form action={signOutAction}><Button secondary type="submit">{copy.buttons.signOut}</Button></form>
        </div>
      </header>
      {children}
    </div>
  );
}
