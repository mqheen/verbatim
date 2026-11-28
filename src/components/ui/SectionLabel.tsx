import type { ReactNode } from "react";
import { cn } from "./cn";

// A numbered section label with a heavy rule under it, like the heading of a
// form or a data sheet: "02  LEDGER ............ [actions]".
export function SectionLabel({ index, children, right, id, className }: { index: string; children: ReactNode; right?: ReactNode; id?: string; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2 border-b border-rule pb-1.5", className)}>
      <span className="label hidden text-ink tabular-nums" aria-hidden>
        {index}
      </span>
      <h2 id={id} className="text-sm font-semibold text-ink">
        {children}
      </h2>
      {right && <div className="ml-auto flex min-w-0 items-center gap-2">{right}</div>}
    </div>
  );
}
