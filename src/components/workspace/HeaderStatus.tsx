"use client";

import { Loader2 } from "lucide-react";
import { formatCost, runStatusText, type RunSummary } from "@/lib/run-status";

// Run status and cost so far, for the sticky header.
export function HeaderStatus({ summary, mock }: { summary: RunSummary; mock: boolean }) {
  if (summary.total === 0) return null;
  const busy = summary.running + summary.waiting > 0;
  return (
    <div className="flex min-w-0 items-center gap-3 text-xs text-ink-muted tabular-nums" aria-live="polite">
      <span className="flex items-center gap-1.5 truncate">
        {busy && <Loader2 className="h-3.5 w-3.5 shrink-0 motion-safe:animate-spin" aria-hidden />}
        <span className="truncate font-medium text-ink">{runStatusText(summary)}</span>
      </span>
      <span className="hidden h-3 w-px bg-line-strong sm:block" aria-hidden />
      <span className="hidden truncate sm:inline">
        {mock ? "Mock run, no API cost" : `${formatCost(summary.costUsd)} so far · ${summary.tokens.toLocaleString()} tokens`}
      </span>
    </div>
  );
}
