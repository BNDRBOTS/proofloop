import Link from "next/link";
import { copy } from "@/lib/copy";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";

export default function HomePage() {
  const steps = [
    copy.landing.stepOne,
    copy.landing.stepTwo,
    copy.landing.stepThree,
    copy.landing.stepFour,
  ];
  return (
    <main className="space-y-10 py-12">
      <header className="flex items-center justify-between">
        <span className="text-xl font-bold tracking-tight">{copy.brand}</span>
        <Link className="text-sm font-semibold text-leaf underline" href="/app">
          {copy.labels.yourProjects}
        </Link>
      </header>
      <section className="max-w-3xl space-y-6">
        <h1 className="text-5xl font-bold leading-tight tracking-tight">{copy.landing.title}</h1>
        <p className="text-xl leading-relaxed text-ink/75">{copy.landing.intro}</p>
        <Link href="/api/auth/github">
          <Button>{copy.landing.start}</Button>
        </Link>
      </section>
      <section className="grid gap-4 md:grid-cols-3">
        {[copy.landing.promiseOne, copy.landing.promiseTwo, copy.landing.promiseThree].map((promise) => (
          <Card key={promise}>
            <p className="text-lg leading-relaxed">{promise}</p>
          </Card>
        ))}
      </section>
      <Card>
        <h2 className="mb-4 text-2xl font-bold">{copy.landing.howItWorks}</h2>
        <ol className="list-inside list-decimal space-y-2 text-lg text-ink/80">
          {steps.map((step) => <li key={step}>{step}</li>)}
        </ol>
      </Card>
    </main>
  );
}
