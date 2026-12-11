import { copy } from "@/lib/copy";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { signInAction } from "@/app/app/actions";

export const dynamic = "force-dynamic";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  const params = await searchParams;
  return (
    <main className="mx-auto max-w-xl space-y-6 py-16">
      <Card>
        <h1 className="text-3xl font-bold">{copy.signIn.title}</h1>
        <p className="mt-3 text-lg leading-relaxed text-ink/75">{copy.signIn.body}</p>
        {params.message ? <p className="mt-4 rounded-xl bg-amber-50 p-4 text-ink/80">{params.message}</p> : null}
        <form action={signInAction} className="mt-6 space-y-4">
          <label className="proofloop-label" htmlFor="githubKey">{copy.labels.githubKey}</label>
          <input className="proofloop-input" id="githubKey" name="githubKey" type="password" autoComplete="off" required />
          <p className="text-sm leading-relaxed text-ink/65">{copy.labels.keyHelp}</p>
          <Button type="submit">{copy.buttons.signIn}</Button>
        </form>
      </Card>
    </main>
  );
}
