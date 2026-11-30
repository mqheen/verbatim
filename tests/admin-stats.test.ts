import assert from "node:assert/strict";
import { test } from "node:test";
import { parseAdminStats, SERIES_DAYS, usd } from "../src/lib/admin-stats";

const raw = (over: Record<string, unknown> = {}) => ({
  users: 3,
  reviews: 5,
  documents: 8,
  model_calls: 9,
  total_cost_usd: 0.9,
  documents_billed: 6,
  series: [{ day: "2026-11-29", calls: 4, cost_usd: 0.4 }],
  ...over,
});

test("the totals carry over and cost per document is the total over billed documents", () => {
  const s = parseAdminStats(raw(), "2026-11-30");
  assert.ok(s);
  assert.equal(s.users, 3);
  assert.equal(s.documents, 8);
  assert.equal(s.modelCalls, 9);
  assert.ok(Math.abs((s.costPerDocumentUsd ?? 0) - 0.15) < 1e-9);
});

test("no billed documents means no cost per document, not a divide by zero", () => {
  const s = parseAdminStats(raw({ documents_billed: 0, total_cost_usd: 0 }), "2026-11-30");
  assert.equal(s?.costPerDocumentUsd, null);
});

test("the series is the last 30 days ending today, oldest first, with empty days as zero", () => {
  const s = parseAdminStats(raw(), "2026-11-30");
  assert.ok(s);
  assert.equal(s.series.length, SERIES_DAYS);
  assert.equal(s.series[0].day, "2026-11-01");
  assert.equal(s.series[SERIES_DAYS - 1].day, "2026-11-30");
  const day = s.series.find((p) => p.day === "2026-11-29");
  assert.deepEqual(day, { day: "2026-11-29", calls: 4, costUsd: 0.4 });
  assert.equal(s.series.find((p) => p.day === "2026-11-30")?.calls, 0);
});

test("the series crosses a month and a year boundary correctly", () => {
  const s = parseAdminStats(raw({ series: [] }), "2027-01-10");
  assert.equal(s?.series[0].day, "2026-12-12");
});

test("anything that is not the expected shape is refused", () => {
  assert.equal(parseAdminStats(null, "2026-11-30"), null);
  assert.equal(parseAdminStats({}, "2026-11-30"), null);
  assert.equal(parseAdminStats(raw({ users: -1 }), "2026-11-30"), null);
  assert.equal(parseAdminStats(raw({ series: [{ day: "yesterday", calls: 1, cost_usd: 0 }] }), "2026-11-30"), null);
});

test("amounts under a cent keep their digits", () => {
  assert.equal(usd(0), "$0.00");
  assert.equal(usd(0.0031), "$0.0031");
  assert.equal(usd(12.345), "$12.35");
});
