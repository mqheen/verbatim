import assert from "node:assert/strict";
import { test } from "node:test";
import { BudgetTracker, DEFAULT_OUTPUT_TOKENS, parseMaxCost, skippedMessage } from "../eval/budget";
import { dailyCallsFor, DEFAULT_GLOBAL_DAILY_CALLS, globalDailyCalls, LIVE_MONTHLY_TARGET_USD, worstMonthUsd } from "../src/lib/budget";
import { costUsd } from "../src/lib/pricing";
import { SAVED } from "../src/lib/saved-results";

const MODEL = "claude-sonnet-5-5";

test("the first contract is estimated from cautious defaults and a known price", () => {
  const t = new BudgetTracker(MODEL, 1);
  const est = t.estimate(60_000)!;
  const expected = costUsd(MODEL, Math.ceil(60_000 / 3 + 1500), DEFAULT_OUTPUT_TOKENS)!;
  assert.equal(est, expected);
  assert.ok(est > 0 && est < 1);
});

test("a model with no price cannot be capped, so nothing may start", () => {
  const t = new BudgetTracker("some-unpriced-model", 5);
  assert.equal(t.estimate(1000), null);
  assert.equal(t.canStart(1000).ok, false);
});

test("a contract may start while the total plus its estimate stays within the cap", () => {
  const t = new BudgetTracker(MODEL, 1);
  const est = t.estimate(50_000)!;
  t.spentUsd = 1 - est; // exactly at the cap with this contract
  assert.equal(t.canStart(50_000).ok, true);
  t.spentUsd = 1 - est + 0.0001; // a hair over
  assert.equal(t.canStart(50_000).ok, false);
});

test("once contracts are measured, estimates follow what was really used, with headroom", () => {
  const t = new BudgetTracker(MODEL, 10);
  t.record(40_000, { inputTokens: 10_000, outputTokens: 2_000, costUsd: costUsd(MODEL, 10_000, 2_000) });
  const est = t.estimate(80_000)!;
  // twice the characters and 25% headroom on both sides
  const expected = costUsd(MODEL, Math.ceil(80_000 * (10_000 / 40_000) * 1.25), Math.ceil(2_000 * 1.25))!;
  assert.equal(est, expected);
  assert.ok(Math.abs(t.spentUsd - costUsd(MODEL, 10_000, 2_000)!) < 1e-12);
});

test("a run stops before the contract that would pass the cap, and reports what was skipped", () => {
  const cap = 0.1;
  const t = new BudgetTracker(MODEL, cap);
  const contracts = Array.from({ length: 12 }, (_, i) => ({ title: `Contract ${i + 1}`, chars: 60_000 }));
  const usage = { inputTokens: 15_000, outputTokens: 2_000, costUsd: costUsd(MODEL, 15_000, 2_000) }; // about $0.05 each
  const done: string[] = [];
  let skipped: string[] = [];
  for (const [i, c] of contracts.entries()) {
    const next = t.canStart(c.chars);
    if (!next.ok) {
      skipped = contracts.slice(i).map((x) => x.title);
      break;
    }
    t.record(c.chars, usage);
    done.push(c.title);
  }
  assert.ok(done.length >= 1 && done.length < contracts.length, "it ran some and skipped some");
  assert.equal(done.length + skipped.length, contracts.length);
  assert.deepEqual(skipped[0], `Contract ${done.length + 1}`); // the skipped list starts right after the last one run
  assert.ok(t.spentUsd <= cap, "the real total stays under the cap");
  const msg = skippedMessage(skipped, t.spentUsd, 0.05, cap);
  assert.match(msg, /Stopped by --max-cost \$0\.10/);
  assert.match(msg, new RegExp(`Skipped ${skipped.length} contracts`));
});

test("the first contract is skipped too if even it would pass the cap", () => {
  const t = new BudgetTracker(MODEL, 0.001);
  assert.equal(t.canStart(100_000).ok, false);
});

test("skippedMessage lists five and counts the rest", () => {
  const titles = Array.from({ length: 8 }, (_, i) => `C${i}`);
  const msg = skippedMessage(titles, 1, 0.5, 1.2);
  assert.match(msg, /and 3 more/);
  assert.match(skippedMessage(["only"], 1, 0.5, 1.2), /Skipped 1 contract:/);
});

test("--max-cost accepts a positive number and refuses anything else", () => {
  assert.equal(parseMaxCost(undefined), null);
  assert.equal(parseMaxCost("2.5"), 2.5);
  for (const bad of ["0", "-1", "abc", ""]) assert.throws(() => parseMaxCost(bad), /--max-cost/);
});

test("the default global daily cap keeps the live site near $5 a month at the current cost per document", () => {
  const costs = Object.values(SAVED.entries).map((e) => e.review.usage.costUsd!);
  const perDoc = costs.reduce((a, b) => a + b, 0) / costs.length; // measured on the saved real runs
  const month = worstMonthUsd(DEFAULT_GLOBAL_DAILY_CALLS, perDoc);
  assert.ok(month <= LIVE_MONTHLY_TARGET_USD * 1.1, `a full month of calls would cost $${month.toFixed(2)}`);
  assert.ok(month >= LIVE_MONTHLY_TARGET_USD * 0.7, `the cap is far below the target ($${month.toFixed(2)}); raise it`);
  assert.equal(dailyCallsFor(LIVE_MONTHLY_TARGET_USD, perDoc), DEFAULT_GLOBAL_DAILY_CALLS);
});

test("the cap can be set from the environment, and falls back to the default for a bad value", () => {
  assert.equal(globalDailyCalls({}), DEFAULT_GLOBAL_DAILY_CALLS);
  assert.equal(globalDailyCalls({ VERBATIM_GLOBAL_DAILY_CALLS: "40" }), 40);
  assert.equal(globalDailyCalls({ VERBATIM_GLOBAL_DAILY_CALLS: "0" }), 0);
  assert.equal(globalDailyCalls({ VERBATIM_GLOBAL_DAILY_CALLS: "-3" }), DEFAULT_GLOBAL_DAILY_CALLS);
  assert.equal(globalDailyCalls({ VERBATIM_GLOBAL_DAILY_CALLS: "lots" }), DEFAULT_GLOBAL_DAILY_CALLS);
  assert.equal(globalDailyCalls({ VERBATIM_GLOBAL_DAILY_CALLS: "" }), DEFAULT_GLOBAL_DAILY_CALLS);
  assert.equal(dailyCallsFor(0, 0.01), 0);
});
