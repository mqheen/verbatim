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

// A row of the before and after table. Every value comes from one of the two summary files.
export interface CompareRow {
  key: string;
  label: string;
  before: number | null;
  after: number | null;
  kind: "percent" | "count" | "usd" | "seconds";
  /** Which direction is an improvement, or null when neither is (cost and speed are just reported). */
  better: "higher" | "lower" | null;
}

// Before and after a change, on the same checklist. Metrics are the ones after the quote check.
export function compareSummaries(before: EvalSummary, after: EvalSummary): CompareRow[] {
  const row = (key: string, label: string, b: number | null, a: number | null, kind: CompareRow["kind"], better: CompareRow["better"]): CompareRow => ({ key, label, before: b, after: a, kind, better });
  return [
    row("contracts", "Contracts evaluated", before.contracts, after.contracts, "count", null),
    row("precision", "Precision", before.verified.precision, after.verified.precision, "percent", "higher"),
    row("recall", "Recall", before.verified.recall, after.verified.recall, "percent", "higher"),
    row("f1", "F1", before.verified.f1, after.verified.f1, "percent", "higher"),
    row("accuracy", "Accuracy", before.verified.accuracy, after.verified.accuracy, "percent", "higher"),
    row("quoteMatchRate", "Right clause quoted", before.quoteMatchRate, after.quoteMatchRate, "percent", "higher"),
    row("quotesKept", "Quotes kept", before.quotesKept, after.quotesKept, "count", null),
    row("quotesDropped", "Quotes thrown out", before.quotesDropped, after.quotesDropped, "count", "lower"),
    row("unsupportedAnswers", "Answers thrown out", before.unsupportedAnswers, after.unsupportedAnswers, "count", "lower"),
    row("costPerContract", "Cost per contract", before.costPerContractUsd, after.costPerContractUsd, "usd", null),
    row("latency", "Seconds per contract", before.avgLatencyMs / 1000, after.avgLatencyMs / 1000, "seconds", null),
  ];
}

// Two models on the same contracts, side by side. The metrics are given twice: after the quote
// check (what a person would see) and from the model's raw claims (before the check). "Answers
// thrown out" and "quotes thrown out" only exist after the check, since they are what it does.
export function compareModels(a: EvalSummary, b: EvalSummary): CompareRow[] {
  const row = (key: string, label: string, x: number | null, y: number | null, kind: CompareRow["kind"], better: CompareRow["better"]): CompareRow => ({ key, label, before: x, after: y, kind, better });
  return [
    row("contracts", "Contracts evaluated", a.contracts, b.contracts, "count", null),
    row("v-precision", "Precision, after the quote check", a.verified.precision, b.verified.precision, "percent", "higher"),
    row("v-recall", "Recall, after the quote check", a.verified.recall, b.verified.recall, "percent", "higher"),
    row("v-f1", "F1, after the quote check", a.verified.f1, b.verified.f1, "percent", "higher"),
    row("c-precision", "Precision, model's raw claims", a.claimed.precision, b.claimed.precision, "percent", "higher"),
    row("c-recall", "Recall, model's raw claims", a.claimed.recall, b.claimed.recall, "percent", "higher"),
    row("c-f1", "F1, model's raw claims", a.claimed.f1, b.claimed.f1, "percent", "higher"),
    row("unsupportedAnswers", "Answers thrown out", a.unsupportedAnswers, b.unsupportedAnswers, "count", "lower"),
    row("quotesDropped", "Quotes dropped", a.quotesDropped, b.quotesDropped, "count", "lower"),
    row("quotesKept", "Quotes kept", a.quotesKept, b.quotesKept, "count", null),
    row("costPerContract", "Cost per contract", a.costPerContractUsd, b.costPerContractUsd, "usd", null),
    row("latency", "Seconds per contract", a.avgLatencyMs / 1000, b.avgLatencyMs / 1000, "seconds", null),
  ];
}

/** The change from before to after, or null if either is missing. */
export function delta(r: CompareRow): number | null {
  return r.before === null || r.after === null ? null : r.after - r.before;
}

/** Both runs must cover the same number of contracts for the comparison to be fair. */
export function sameSample(before: EvalSummary, after: EvalSummary): boolean {
  return sameContracts(before, after) && before.model === after.model;
}

/** The same number of contracts and questions (the runner always takes them in the same order). */
export function sameContracts(a: EvalSummary, b: EvalSummary): boolean {
  return a.contracts === b.contracts && a.questionsPerContract === b.questionsPerContract;
}
