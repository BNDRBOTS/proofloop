"use client";

import { useEffect } from "react";
import { copy } from "@/lib/copy";

export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    // Raw error details stay server-side; the page shows plain English only.
    console.error("proofloop page error", error);
  }, [error]);
  return (
    <main className="proofloop-card my-20 space-y-4">
      <h1 className="text-2xl font-bold">This page did not open</h1>
      <p>{copy.errors.loadFailed.replace("{activity}", "opening this page").replace("{ref}", error.digest?.slice(0, 8) ?? "PLEASE-RETRY")}</p>
      <a className="proofloop-button" href="/app">{copy.buttons.goBack}</a>
    </main>
  );
}
