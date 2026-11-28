import { formatCost } from "@/lib/run-status";
import { formatMs, type StageTimings } from "@/lib/stage-timings";
import type { Usage } from "@/lib/types";

// Elapsed time per stage and the cost, kept after the run. Times are measured in
// the browser when each stage event arrived, so they include the network. In
// mock mode there is no model call, so there is no cost to show.
export function StageReadout({ timings, usage, mock }: { timings: StageTimings; usage: Usage; mock: boolean }) {
  const rows: [string, string][] = [
    ["Extract", formatMs(timings.extractMs)],
    [mock ? "Mock" : "Model", formatMs(timings.modelMs)],
    ["Check", formatMs(timings.checkMs)],
    ["Total", formatMs(timings.totalMs)],
    ["Cost", mock ? "none" : formatCost(usage.costUsd)],
  ];
  return (
    <dl className="grid grid-cols-5 border border-line bg-surface" aria-label="What the last review took">
      {rows.map(([k, v]) => (
        <div key={k} className="min-w-0 border-r border-line px-2 py-1.5 last:border-r-0 sm:px-3">
          <dt className="label truncate text-[10px]">{k}</dt>
          <dd className="font-mono text-[12px] font-medium whitespace-nowrap tabular-nums text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
