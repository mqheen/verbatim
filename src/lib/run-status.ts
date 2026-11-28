import type { DocumentReview } from "./types";

export type RunState =
  | { state: "waiting" | "running" | "cancelled" }
  | { state: "done"; review: DocumentReview }
  | { state: "error"; error: string };

export interface RunSummary {
  total: number;
  waiting: number;
  running: number;
  done: number;
  failed: number;
  cancelled: number;
  tokens: number;
  costUsd: number | null; // null if any finished document had no known price
  modelMs: number;
}

// Counts for the header: how far the run is, and what it cost so far. Only
// finished documents count toward tokens and cost, since those are the only
// real numbers we have.
export function summarizeRun(results: RunState[]): RunSummary {
  const s: RunSummary = { total: results.length, waiting: 0, running: 0, done: 0, failed: 0, cancelled: 0, tokens: 0, costUsd: 0, modelMs: 0 };
  for (const r of results) {
    if (r.state === "error") s.failed++;
    else if (r.state !== "done") s[r.state]++;
    else {
      s.done++;
      const u = r.review.usage;
      s.tokens += u.inputTokens + u.outputTokens;
      s.modelMs += u.latencyMs;
      s.costUsd = s.costUsd === null || u.costUsd === null ? null : s.costUsd + u.costUsd;
    }
  }
  return s;
}

// One short line for the header, e.g. "Reviewing 2 of 5" or "5 reviewed, 1 failed".
export function runStatusText(s: RunSummary): string {
  if (s.total === 0) return "";
  const finished = s.done + s.failed + s.cancelled;
  if (s.running > 0 || s.waiting > 0) return `Reviewing ${Math.min(finished + 1, s.total)} of ${s.total}`;
  const parts = [`${s.done} reviewed`];
  if (s.failed) parts.push(`${s.failed} failed`);
  if (s.cancelled) parts.push(`${s.cancelled} cancelled`);
  return parts.join(", ");
}

export function formatCost(costUsd: number | null): string {
  if (costUsd === null) return "cost n/a";
  if (costUsd === 0) return "$0.00";
  return costUsd < 0.01 ? `$${costUsd.toFixed(4)}` : `$${costUsd.toFixed(2)}`;
}

export interface UsageRow {
  name: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number | null;
  latencyMs: number;
}

// One row per finished document, for the cost popover. Only finished
// documents have usage, so only they appear.
export function usageBreakdown(results: [name: string, result: RunState][]): UsageRow[] {
  return results.flatMap(([name, r]) => {
    if (r.state !== "done") return [];
    const u = r.review.usage;
    return [{ name, inputTokens: u.inputTokens, outputTokens: u.outputTokens, costUsd: u.costUsd, latencyMs: u.latencyMs }];
  });
}
