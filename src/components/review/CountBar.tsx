"use client";

import { AlertTriangle, CheckCircle2, CircleDashed } from "lucide-react";
import { cn } from "@/components/ui/cn";
import type { StatusCounts, StatusFilter } from "@/lib/summary";
import type { CellStatus } from "@/lib/types";
import { useCountUp } from "./useCountUp";

const CELLS: { status: CellStatus; label: string; short: string; Icon: typeof CheckCircle2; tone: string }[] = [
  { status: "found", label: "Verified", short: "Verified", Icon: CheckCircle2, tone: "text-verified-ink" },
  { status: "not_found", label: "Not in document", short: "Not in document", Icon: CircleDashed, tone: "text-ink" },
  { status: "unsupported", label: "Thrown out", short: "Thrown out", Icon: AlertTriangle, tone: "text-thrown-ink" },
];

function Cell({ status, n, active, onPick }: { status: CellStatus; n: number; active: boolean; onPick: () => void }) {
  const c = CELLS.find((x) => x.status === status)!;
  const shown = useCountUp(n);
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={`${c.label}: ${n}. ${active ? "Showing only these. Press to show all." : "Press to show only these."}`}
      onClick={onPick}
      className={cn(
        "relative flex flex-1 flex-col items-start gap-0.5 border-r border-line px-3 py-2 text-left last:border-r-0 sm:px-4",
        active ? "bg-ink text-paper" : "bg-surface hover:bg-surface-2",
      )}
    >
      <span className={cn("label flex items-center gap-1.5 whitespace-nowrap", active ? "text-paper" : "text-ink-muted")}>
        <c.Icon className={cn("h-3 w-3", active ? "text-paper" : c.tone)} aria-hidden />
        {c.short}
      </span>
      <span className={cn("font-mono text-[2rem] leading-none font-medium tabular-nums", active ? "text-paper" : c.tone)} aria-hidden>
        {String(shown).padStart(2, "0")}
      </span>
    </button>
  );
}

// The three totals are the filter: press one to show only those answers, press
// it again to show everything. The thin bar under them is the same split.
export function CountBar({ counts, filter, onFilter }: { counts: StatusCounts; filter: StatusFilter; onFilter: (f: StatusFilter) => void }) {
  const total = counts.found + counts.not_found + counts.unsupported;
  const pct = (n: number) => (total === 0 ? 0 : (n / total) * 100);
  return (
    <div>
      <div role="group" aria-label="Filter answers by state" className="flex border border-rule">
        {CELLS.map((c) => (
          <Cell key={c.status} status={c.status} n={counts[c.status]} active={filter === c.status} onPick={() => onFilter(filter === c.status ? "all" : c.status)} />
        ))}
      </div>
      <div className="mt-1.5 flex h-1.5 w-full overflow-hidden bg-surface-3" role="img" aria-label={`${counts.found} verified, ${counts.not_found} not in the document, ${counts.unsupported} thrown out, of ${total} answers`}>
        <span className="h-full bg-verified" style={{ width: `${pct(counts.found)}%` }} />
        <span className="h-full bg-ink-faint" style={{ width: `${pct(counts.not_found)}%` }} />
        <span className="hatch h-full bg-thrown/70" style={{ width: `${pct(counts.unsupported)}%`, backgroundImage: "repeating-linear-gradient(135deg, var(--thrown) 0 2px, transparent 2px 4px)" }} />
      </div>
    </div>
  );
}
