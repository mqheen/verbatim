import { test } from "node:test";
import assert from "node:assert/strict";
import { formatCost, runStatusText, summarizeRun, type RunState } from "../src/lib/run-status";
import type { DocumentReview } from "../src/lib/types";

function done(costUsd: number | null, tokens = 100): RunState {
  const review: DocumentReview = {
    documentName: "d.pdf",
    pageCount: 1,
    answers: [],
    usage: { model: "m", inputTokens: tokens, outputTokens: 10, costUsd, latencyMs: 1000 },
  };
  return { state: "done", review };
}

test("counts states and only adds real usage from finished documents", () => {
  const s = summarizeRun([done(0.01), done(0.02), { state: "running" }, { state: "waiting" }, { state: "error", error: "x" }]);
  assert.equal(s.total, 5);
  assert.equal(s.done, 2);
  assert.equal(s.running, 1);
  assert.equal(s.failed, 1);
  assert.equal(s.tokens, 220);
  assert.ok(Math.abs(s.costUsd! - 0.03) < 1e-12);
  assert.equal(s.modelMs, 2000);
});

test("cost is unknown if any finished document has no price", () => {
  assert.equal(summarizeRun([done(0.01), done(null)]).costUsd, null);
});

test("status line", () => {
  assert.equal(runStatusText(summarizeRun([])), "");
  assert.equal(runStatusText(summarizeRun([done(0), { state: "running" }, { state: "waiting" }])), "Reviewing 2 of 3");
  assert.equal(runStatusText(summarizeRun([done(0), { state: "error", error: "x" }])), "1 reviewed, 1 failed");
  assert.equal(runStatusText(summarizeRun([done(0), { state: "cancelled" }])), "1 reviewed, 1 cancelled");
});

test("formatCost", () => {
  assert.equal(formatCost(null), "cost n/a");
  assert.equal(formatCost(0), "$0.00");
  assert.equal(formatCost(0.0042), "$0.0042");
  assert.equal(formatCost(1.234), "$1.23");
});
