import type { ReactNode } from "react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`proofloop-card ${className}`}>{children}</section>;
}

export function StatusPill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex rounded-full bg-leaf/10 px-3 py-1 text-sm font-semibold text-leaf">{children}</span>
  );
}
