import assert from "node:assert/strict";
import { test } from "node:test";
import { compareSummaries, delta, sameSample, type EvalSummary } from "../src/lib/eval-summary";

const m = (p: number, r: number) => ({ precision: p, recall: r, f1: (2 * p * r) / (p + r), accuracy: 0.9, tp: 1, fp: 1, fn: 1, tn: 1 });
const summary = (over: Partial<EvalSummary> = {}): EvalSummary => ({
  version: 1,
  date: "2026-11-30T00:00:00.000Z",
  model: "claude-sonnet-5-5",
  contracts: 40,
  questionsPerContract: 12,
  verified: m(0.9, 0.8),
  claimed: m(0.9, 0.8),
  quoteMatchRate: 0.99,
  quotesKept: 200,
  quotesDropped: 4,
  unsupportedAnswers: 1,
  failedContracts: 0,
  totalCostUsd: 1.6,
  costPerContractUsd: 0.04,
  avgLatencyMs: 10_000,
  ...over,
});

test("every row takes its before from one file and its after from the other", () => {
  const rows = compareSummaries(summary(), summary({ verified: m(0.95, 0.85), quotesDropped: 1, costPerContractUsd: 0.05, avgLatencyMs: 12_000 }));
  const by = Object.fromEntries(rows.map((r) => [r.key, r]));
  assert.equal(by.precision.before, 0.9);
  assert.equal(by.precision.after, 0.95);
  assert.equal(by.quotesDropped.before, 4);
  assert.equal(by.quotesDropped.after, 1);
  assert.equal(by.costPerContract.after, 0.05);
  assert.equal(by.latency.before, 10);
  assert.equal(by.latency.after, 12);
});

test("metrics are the ones after the quote check, not the model's own claims", () => {
  const rows = compareSummaries(summary({ claimed: m(0.5, 0.5) }), summary({ claimed: m(0.6, 0.6) }));
  assert.equal(rows.find((r) => r.key === "precision")?.before, 0.9);
});

test("the change is after minus before, and missing numbers give no change", () => {
  const rows = compareSummaries(summary(), summary({ quotesDropped: 1, costPerContractUsd: null }));
  assert.equal(delta(rows.find((r) => r.key === "quotesDropped")!), -3);
  assert.equal(delta(rows.find((r) => r.key === "costPerContract")!), null);
});

test("cost and speed are reported, never called better or worse", () => {
  const rows = compareSummaries(summary(), summary());
  for (const k of ["costPerContract", "latency", "contracts", "quotesKept"]) assert.equal(rows.find((r) => r.key === k)?.better, null);
});

test("a comparison is only fair on the same contracts, questions and model", () => {
  assert.equal(sameSample(summary(), summary()), true);
  assert.equal(sameSample(summary(), summary({ contracts: 33 })), false);
  assert.equal(sameSample(summary(), summary({ model: "claude-opus-5-5" })), false);
});

import { compareModels } from "../src/lib/eval-summary";

test("two models are compared after the quote check and from the raw claims, separately", () => {
  const sonnet = summary({ verified: m(0.9, 0.8), claimed: m(0.92, 0.82), unsupportedAnswers: 1, quotesDropped: 4 });
  const haiku = summary({ model: "claude-haiku-5-5", verified: m(0.7, 0.6), claimed: m(0.8, 0.7), unsupportedAnswers: 9, quotesDropped: 20 });
  const by = Object.fromEntries(compareModels(sonnet, haiku).map((r) => [r.key, r]));
  assert.deepEqual([by["v-precision"].before, by["v-precision"].after], [0.9, 0.7]);
  assert.deepEqual([by["c-precision"].before, by["c-precision"].after], [0.92, 0.8]);
  assert.deepEqual([by["c-recall"].before, by["c-recall"].after], [0.82, 0.7]);
  assert.deepEqual([by.unsupportedAnswers.before, by.unsupportedAnswers.after], [1, 9]);
  assert.deepEqual([by.quotesDropped.before, by.quotesDropped.after], [4, 20]);
  assert.equal(sameSample(sonnet, haiku), false, "different models are not the same sample");
});
