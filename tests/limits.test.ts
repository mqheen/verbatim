import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_GLOBAL_DAILY_CALLS } from "../src/lib/budget";
import { allowance, checkDocument, claimMessage, limitsFromEnv, LIMIT_DEFAULTS, resetClock, untilText, type Claim } from "../src/lib/limits";

test("defaults match the brief, and the global cap is the budget default", () => {
  const l = limitsFromEnv({});
  assert.equal(l.docsPerDay, 10);
  assert.equal(l.maxPages, 60);
  assert.equal(l.maxFileBytes, 20 * 1024 * 1024);
  assert.equal(l.globalDailyCalls, DEFAULT_GLOBAL_DAILY_CALLS);
  assert.equal(LIMIT_DEFAULTS.docsPerDay, 10);
});

test("limits come from the environment, and bad values fall back", () => {
  const l = limitsFromEnv({ VERBATIM_LIMIT_DOCS_PER_DAY: "3", VERBATIM_LIMIT_PAGES: "20", VERBATIM_LIMIT_FILE_MB: "5", VERBATIM_GLOBAL_DAILY_CALLS: "40" });
  assert.deepEqual(l, { docsPerDay: 3, maxPages: 20, maxFileBytes: 5 * 1024 * 1024, globalDailyCalls: 40 });
  const bad = limitsFromEnv({ VERBATIM_LIMIT_DOCS_PER_DAY: "0", VERBATIM_LIMIT_PAGES: "-4", VERBATIM_LIMIT_FILE_MB: "big", VERBATIM_GLOBAL_DAILY_CALLS: "x" });
  assert.equal(bad.docsPerDay, 10);
  assert.equal(bad.maxPages, 60);
  assert.equal(bad.maxFileBytes, 20 * 1024 * 1024);
  assert.equal(bad.globalDailyCalls, DEFAULT_GLOBAL_DAILY_CALLS);
});

test("a document over the size or page limit is refused with the numbers", () => {
  const l = limitsFromEnv({});
  assert.deepEqual(checkDocument({ sizeBytes: 1000, pages: ["a"] }, l), { ok: true });
  const big = checkDocument({ sizeBytes: 25 * 1024 * 1024 }, l);
  assert.equal(big.ok, false);
  assert.match((big as { message: string }).message, /That file is 25 MB\. The limit is 20 MB\./);
  const long = checkDocument({ sizeBytes: 1000, pages: Array.from({ length: 61 }, () => "text") }, l);
  assert.equal(long.ok, false);
  assert.match((long as { message: string }).message, /61 pages\. The limit is 60 pages\./);
  assert.deepEqual(checkDocument({ sizeBytes: 1000, pages: Array.from({ length: 60 }, () => "text") }, l), { ok: true });
});

test("a scanned PDF with no text gets a clear explanation", () => {
  const r = checkDocument({ sizeBytes: 1000, pages: ["", "  \n ", ""] }, limitsFromEnv({}));
  assert.equal(r.ok, false);
  assert.equal((r as { reason: string }).reason, "no_text");
  assert.match((r as { message: string }).message, /scan/);
});

test("the message says which limit was hit and when it resets", () => {
  const now = new Date("2026-11-28T19:00:00Z");
  const user: Claim = { ok: false, reason: "user_daily", used: 10, limit: 10, resets_at: "2026-11-29T00:00:00+00:00" };
  assert.equal(claimMessage(user as Extract<Claim, { ok: false }>, now), "You have used your 10 documents for today. It resets at 00:00 UTC (in 5 hours).");
  const global = claimMessage({ ok: false, reason: "global_daily", used: 16, limit: 16, resets_at: "2026-11-29T00:00:00Z" }, now);
  assert.match(global, /daily limit for reviewing new documents/);
  assert.match(global, /sample documents still work/);
});

test("time until reset reads naturally", () => {
  const now = new Date("2026-11-28T23:20:00Z");
  assert.equal(untilText("2026-11-29T00:00:00Z", now), "in 40 minutes");
  assert.equal(untilText("2026-11-29T00:00:20Z", new Date("2026-11-29T00:00:00Z")), "in less than a minute");
  assert.equal(untilText("2026-11-29T00:00:00Z", new Date("2026-11-28T00:00:00Z")), "in 24 hours");
  assert.equal(resetClock("2026-11-29T00:00:00Z"), "00:00 UTC");
});

test("the allowance is what is left, never negative", () => {
  assert.deepEqual(allowance(3, 10), { used: 3, limit: 10, left: 7, exhausted: false });
  assert.deepEqual(allowance(12, 10), { used: 12, limit: 10, left: 0, exhausted: true });
});

import { cronAuthorized, dueForDeletion, expiryFor, isExpired, retentionDays, retentionText } from "../src/lib/retention";

test("retention days come from the environment, with a default of 30", () => {
  assert.equal(retentionDays({}), 30);
  assert.equal(retentionDays({ VERBATIM_RETENTION_DAYS: "7" }), 7);
  for (const bad of ["0", "-1", "abc", "", "1.5", "99999"]) assert.equal(retentionDays({ VERBATIM_RETENTION_DAYS: bad }), 30, bad);
  assert.equal(retentionText(1), "1 day");
  assert.equal(retentionText(30), "30 days");
});

test("an expiry date is a whole number of days ahead, and expired means at or before now", () => {
  const now = new Date("2026-11-28T10:00:00Z");
  assert.equal(expiryFor(now, 30).toISOString(), "2026-12-28T10:00:00.000Z");
  assert.equal(isExpired("2026-11-28T10:00:00Z", now), true);
  assert.equal(isExpired("2026-11-28T10:00:01Z", now), false);
});

test("only expired documents are due, and their files go with them", () => {
  const now = new Date("2026-11-28T10:00:00Z");
  const due = dueForDeletion(
    [
      { id: "a", expires_at: "2026-11-01T00:00:00Z", storage_path: "u/r/a.pdf" },
      { id: "b", expires_at: "2026-12-01T00:00:00Z", storage_path: "u/r/b.pdf" },
      { id: "c", expires_at: "2026-10-01T00:00:00Z", storage_path: null },
    ],
    now,
  );
  assert.deepEqual(due.ids, ["a", "c"]);
  assert.deepEqual(due.paths, ["u/r/a.pdf"]);
});

test("the scheduled job needs the right secret, and is shut when none is set", () => {
  const secret = "a-long-random-secret-value";
  assert.equal(cronAuthorized(`Bearer ${secret}`, secret), true);
  assert.equal(cronAuthorized(`Bearer ${secret}x`, secret), false);
  assert.equal(cronAuthorized("Bearer wrong", secret), false);
  assert.equal(cronAuthorized(secret, secret), false); // not a Bearer header
  assert.equal(cronAuthorized(null, secret), false);
  assert.equal(cronAuthorized("Bearer ", secret), false);
  assert.equal(cronAuthorized(`Bearer ${secret}`, undefined), false);
  assert.equal(cronAuthorized("Bearer ", ""), false);
  assert.equal(cronAuthorized("Bearer short", "short"), false); // a short secret is refused outright
});
