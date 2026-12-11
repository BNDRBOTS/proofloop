import Link from "next/link";
import { copy } from "@/lib/copy";

export default function NotFound() {
  return (
    <main className="proofloop-card my-20 space-y-4">
      <h1 className="text-2xl font-bold">This page is not here</h1>
      <p>Nothing was lost. Use the button below to go back to your projects.</p>
      <Link className="proofloop-button" href="/app">{copy.buttons.goBack}</Link>
    </main>
  );
}
