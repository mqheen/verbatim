import { z } from "zod";

// The owner's numbers, as returned by the database function admin_stats(). That function checks
// for itself that the caller is an admin and returns counts and sums only, never document
// content. This file turns its answer into what the page shows. It is pure so it can be tested.

const Count = z.number().int().nonnegative();
const Day = z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), calls: Count, cost_usd: z.number().nonnegative() });

const Raw = z.object({
  users: Count,
  reviews: Count,
  documents: Count,
  model_calls: Count,
  total_cost_usd: z.number().nonnegative(),
  documents_billed: Count,
  series: z.array(Day),
});

export interface DayPoint {
  day: string;
  calls: number;
  costUsd: number;
}

export interface AdminStats {
  users: number;
  reviews: number;
  documents: number;
  modelCalls: number;
  totalCostUsd: number;
  documentsBilled: number;
  /** Total cost over documents that were billed, or null when none were. */
  costPerDocumentUsd: number | null;
  /** The last 30 UTC days ending today, oldest first, with empty days filled in as zero. */
  series: DayPoint[];
}

export const SERIES_DAYS = 30;

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Null when the database gave something other than the expected shape. */
export function parseAdminStats(raw: unknown, today: string): AdminStats | null {
  const r = Raw.safeParse(raw);
  if (!r.success) return null;
  const byDay = new Map(r.data.series.map((s) => [s.day, s]));
  const series: DayPoint[] = [];
  for (let i = SERIES_DAYS - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    const s = byDay.get(day);
    series.push({ day, calls: s?.calls ?? 0, costUsd: s?.cost_usd ?? 0 });
  }
  const d = r.data;
  return {
    users: d.users,
    reviews: d.reviews,
    documents: d.documents,
    modelCalls: d.model_calls,
    totalCostUsd: d.total_cost_usd,
    documentsBilled: d.documents_billed,
    costPerDocumentUsd: d.documents_billed > 0 ? d.total_cost_usd / d.documents_billed : null,
    series,
  };
}

/** "$0.42", or "$0.0031" for amounts under a cent so they do not show as zero. */
export function usd(n: number): string {
  if (n === 0) return "$0.00";
  return n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`;
}
