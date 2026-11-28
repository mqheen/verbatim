import { test } from "node:test";
import assert from "node:assert/strict";
import { isBusy, startable } from "../src/lib/queue";
import { buildReport, localDate, reportToJson } from "../src/lib/report";
import { usageBreakdown } from "../src/lib/run-status";
import { MAX_FILE_BYTES, MAX_FILES, validateFiles } from "../src/lib/upload";
import type { DocumentReview } from "../src/lib/types";

test("at most two reviews run at once, and a finished slot is reused", () => {
  assert.deepEqual(startable(["waiting", "waiting", "waiting", "waiting", "waiting"]), [0, 1]);
  assert.deepEqual(startable(["running", "waiting", "waiting"]), [1]);
  assert.deepEqual(startable(["running", "running", "waiting"]), []);
  assert.deepEqual(startable(["error", "done", "cancelled", "waiting", "waiting", "waiting"]), [3, 4]);
  assert.deepEqual(startable(["error", "running", "waiting"]), [2]);
  assert.deepEqual(startable([]), []);
});

test("a failed or cancelled document does not count as busy", () => {
  assert.equal(isBusy(["done", "error", "cancelled"]), false);
  assert.equal(isBusy(["done", "waiting"]), true);
  assert.equal(isBusy(["running"]), true);
});

const pdf = (name: string, size = 1000, type = "application/pdf") => ({ name, size, type });

test("uploads: friendly reasons for each kind of refusal", () => {
  const r = validateFiles(
    [pdf("have.pdf")],
    [pdf("a.pdf"), pdf("notes.txt", 10, "text/plain"), pdf("empty.pdf", 0), pdf("big.pdf", MAX_FILE_BYTES + 1), pdf("have.pdf"), pdf("a.pdf"), pdf("SCAN.PDF", 5, "")],
  );
  assert.deepEqual(r.accepted.map((f) => f.name), ["a.pdf", "SCAN.PDF"]);
  assert.deepEqual(r.rejected.map((x) => x.name), ["notes.txt", "empty.pdf", "big.pdf", "have.pdf", "a.pdf"]);
  assert.match(r.rejected[0].reason, /Only PDF/);
  assert.match(r.rejected[2].reason, /20 MB/);
  assert.ok(r.rejected.every((x) => !x.reason.includes("—")));
});

test("uploads: the file count is limited", () => {
  const many = Array.from({ length: MAX_FILES + 2 }, (_, i) => pdf(`f${i}.pdf`));
  const r = validateFiles([], many);
  assert.equal(r.accepted.length, MAX_FILES);
  assert.equal(r.rejected.length, 2);
});

const items = [
  { id: "a", question: "A question here?" },
  { id: "b", question: "B question here?" },
  { id: "c", question: "C question here?" },
];
const review: DocumentReview = {
  documentName: "x.pdf",
  pageCount: 3,
  answers: [
    { itemId: "a", status: "found", quotes: [{ text: "the quote", page: 2 }], droppedQuotes: ["not real"], explanation: "because" },
    { itemId: "b", status: "not_found", quotes: [], droppedQuotes: [], explanation: "nothing" },
    { itemId: "c", status: "unsupported", quotes: [], droppedQuotes: ["invented"], explanation: "model's unverified claim" },
  ],
  usage: { model: "m", inputTokens: 10, outputTokens: 5, costUsd: 0.01, latencyMs: 20 },
};

test("the report never carries a thrown-out answer's explanation", () => {
  const rep = buildReport("List", items, [["x.pdf", review], ["bad.pdf", null]], new Date(2026, 10, 28));
  assert.equal(rep.date, "2026-11-28");
  assert.equal(rep.documents.length, 1);
  const [a, b, c] = rep.documents[0].answers;
  assert.deepEqual(a.quotes, [{ text: "the quote", page: 2 }]);
  assert.equal(a.explanation, "because");
  assert.equal(b.label, "Not in document");
  assert.equal(c.label, "Thrown out");
  assert.equal(c.explanation, null);
  assert.deepEqual(c.quotes, []);
  assert.deepEqual(c.rejectedQuotes, ["invented"]);
  const json = reportToJson(rep, new Date(2026, 10, 28));
  assert.ok(!json.includes("unverified claim"));
  assert.equal(JSON.parse(json).documents[0].answers[2].status, "unsupported");
});

test("dates are local and zero padded", () => {
  assert.equal(localDate(new Date(2026, 0, 5)), "2026-01-05");
});

test("usage breakdown lists finished documents only", () => {
  const rows = usageBreakdown([
    ["x.pdf", { state: "done", review }],
    ["y.pdf", { state: "running" }],
    ["z.pdf", { state: "error", error: "no" }],
  ]);
  assert.deepEqual(rows, [{ name: "x.pdf", inputTokens: 10, outputTokens: 5, costUsd: 0.01, latencyMs: 20 }]);
});

import { buildEvalSummary, chartRows, parseEvalSummary } from "../src/lib/eval-summary";

const m = (p: number | null) => ({ precision: p, recall: p, f1: p, accuracy: p, tp: 1, fp: 0, fn: 0, tn: 1 });
const run = {
  now: new Date(Date.UTC(2026, 0, 2)),
  model: "test-model",
  contracts: 4,
  failedContracts: 1,
  questionsPerContract: 12,
  overall: { verified: m(0.5), claimed: m(0.25), quoteMatchRate: null, quotesKept: 3, quotesDropped: 2, unsupportedAnswers: 1 },
  totalCostUsd: 2,
  avgLatencyMs: 1000,
};

test("an eval summary is built from the run and validates", () => {
  const s = buildEvalSummary(run);
  assert.equal(s.costPerContractUsd, 0.5);
  assert.equal(s.date, "2026-01-02T00:00:00.000Z");
  assert.deepEqual(parseEvalSummary(JSON.parse(JSON.stringify(s))), s);
  assert.equal(buildEvalSummary({ ...run, totalCostUsd: null }).costPerContractUsd, null);
  assert.deepEqual(chartRows(s).map((r) => [r.key, r.verified, r.claimed]), [["precision", 0.5, 0.25], ["recall", 0.5, 0.25], ["f1", 0.5, 0.25]]);
});

test("a damaged or foreign summary file is ignored, not shown", () => {
  assert.equal(parseEvalSummary(null), null);
  assert.equal(parseEvalSummary({ version: 1 }), null);
  assert.equal(parseEvalSummary({ ...buildEvalSummary(run), version: 2 }), null);
  assert.equal(parseEvalSummary({ ...buildEvalSummary(run), contracts: 0 }), null);
});
