import { z } from "zod";

// The small summary of an evaluation run that can be committed to the repo
// (eval/summary.json), separate from the full results in eval/results/, which
// are gitignored. The /eval page shows this file and nothing else, so it can
// only ever show numbers that a real run wrote. It contains no scoring logic
// of its own: every metric comes straight from score() in eval/cuad.ts.

const num = z.number().nullable();
const MetricsSchema = z.object({
  precision: num,
  recall: num,
  f1: num,
  accuracy: num,
  tp: z.number().int().nonnegative(),
  fp: z.number().int().nonnegative(),
  fn: z.number().int().nonnegative(),
  tn: z.number().int().nonnegative(),
});

export const EvalSummarySchema = z.object({
  version: z.literal(1),
  date: z.string(), // ISO timestamp of the run
  model: z.string().min(1),
  contracts: z.number().int().positive(),
  questionsPerContract: z.number().int().positive(),
  verified: MetricsSchema, // after the quote check
  claimed: MetricsSchema, // what the model said before the check
  quoteMatchRate: num,
  quotesKept: z.number().int().nonnegative(),
  quotesDropped: z.number().int().nonnegative(),
  unsupportedAnswers: z.number().int().nonnegative(),
  failedContracts: z.number().int().nonnegative(),
  totalCostUsd: num,
  costPerContractUsd: num,
  avgLatencyMs: z.number().nonnegative(),
});

export type EvalSummary = z.infer<typeof EvalSummarySchema>;
export type EvalMetrics = z.infer<typeof MetricsSchema>;

export function parseEvalSummary(value: unknown): EvalSummary | null {
  const r = EvalSummarySchema.safeParse(value);
  return r.success ? r.data : null;
}

// What run-cuad.ts has in hand when a run ends.
export interface RunResult {
  now: Date;
  model: string;
  contracts: number; // contracts that were reviewed without failing
  failedContracts: number;
  questionsPerContract: number;
  overall: {
    verified: EvalMetrics;
    claimed: EvalMetrics;
    quoteMatchRate: number | null;
    quotesKept: number;
    quotesDropped: number;
    unsupportedAnswers: number;
  };
  totalCostUsd: number | null;
  avgLatencyMs: number;
}

export function buildEvalSummary(r: RunResult): EvalSummary {
  return {
    version: 1,
    date: r.now.toISOString(),
    model: r.model,
    contracts: r.contracts,
    questionsPerContract: r.questionsPerContract,
    verified: r.overall.verified,
    claimed: r.overall.claimed,
    quoteMatchRate: r.overall.quoteMatchRate,
    quotesKept: r.overall.quotesKept,
    quotesDropped: r.overall.quotesDropped,
    unsupportedAnswers: r.overall.unsupportedAnswers,
    failedContracts: r.failedContracts,
    totalCostUsd: r.totalCostUsd,
    costPerContractUsd: r.totalCostUsd === null ? null : r.totalCostUsd / Math.max(r.contracts, 1),
    avgLatencyMs: r.avgLatencyMs,
  };
}

// The bars for the chart: precision, recall and F1, after the check and before.
export function chartRows(s: EvalSummary) {
  return (["precision", "recall", "f1"] as const).map((k) => ({
    key: k,
    label: { precision: "Precision", recall: "Recall", f1: "F1" }[k],
    verified: s.verified[k],
    claimed: s.claimed[k],
  }));
}
