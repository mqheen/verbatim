"use client";

import { Loader2 } from "lucide-react";
import { Popover } from "@/components/ui/Popover";
import { formatCost, runStatusText, type RunSummary, type UsageRow } from "@/lib/run-status";

// Run status and cost so far, for the sticky header. The cost opens a small
// breakdown by document. Only finished documents have real numbers.
export function HeaderStatus({ summary, mock, breakdown, detailed = false, savedOnly = false }: { summary: RunSummary; mock: boolean; breakdown: UsageRow[]; detailed?: boolean; savedOnly?: boolean }) {
  if (summary.total === 0) return null;
  const busy = summary.running + summary.waiting > 0;
  const costLabel = savedOnly ? "Saved results, nothing run now" : mock ? "Mock run, no API cost" : `${formatCost(summary.costUsd)} so far · ${summary.tokens.toLocaleString()} tokens`;
  return (
    <div className="flex min-w-0 items-center gap-3 text-xs text-ink-muted tabular-nums">
      <span className="flex items-center gap-1.5 truncate" aria-live="polite">
        {busy && <Loader2 className="h-3.5 w-3.5 shrink-0 motion-safe:animate-spin" aria-hidden />}
        <span className="truncate font-medium text-ink">{runStatusText(summary)}</span>
      </span>
      <span className="hidden h-3 w-px bg-line-strong sm:block" aria-hidden />
      {!detailed && <span className="hidden truncate sm:block">{costLabel}</span>}
      <div className={detailed ? "hidden sm:block" : "hidden"}>
        <Popover label={costLabel} align="left" buttonProps={{ variant: "ghost", size: "sm", className: "h-7 px-2 text-xs tabular-nums", "aria-label": `${costLabel}. Show breakdown by document.` }} panelClassName="w-[min(90vw,30rem)] p-3">
          {() => (
            <div className="text-xs">
              <p className="mb-2 font-medium text-ink">Usage by document</p>
              {breakdown.length === 0 ? (
                <p className="text-ink-muted">Nothing has finished yet.</p>
              ) : (
                <table className="w-full text-left">
                  <thead className="text-ink-muted">
                    <tr>
                      <th className="pb-1 font-medium">Document</th>
                      <th className="pb-1 text-right font-medium">In</th>
                      <th className="pb-1 text-right font-medium">Out</th>
                      <th className="pb-1 text-right font-medium">Cost</th>
                      <th className="pb-1 text-right font-medium">Time</th>
                    </tr>
                  </thead>
                  <tbody className="text-ink">
                    {breakdown.map((r) => (
                      <tr key={r.name} className="border-t border-line">
                        <td className="max-w-40 truncate py-1 pr-2" title={r.name}>
                          {r.name}
                        </td>
                        <td className="py-1 text-right">{r.inputTokens.toLocaleString()}</td>
                        <td className="py-1 text-right">{r.outputTokens.toLocaleString()}</td>
                        <td className="py-1 text-right">{mock ? "none" : formatCost(r.costUsd)}</td>
                        <td className="py-1 text-right">{(r.latencyMs / 1000).toFixed(1)}s</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <p className="mt-2 text-ink-muted">
                {mock ? "Mock mode makes no model calls, so there are no tokens or cost." : "Tokens are what the model reported. Cost uses the price table in the app, and shows n/a for a model it has no price for."}
              </p>
            </div>
          )}
        </Popover>
      </div>
    </div>
  );
}
