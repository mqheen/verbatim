import assert from "node:assert/strict";
import { test } from "node:test";
import { actionRules, SlidingWindow, waitMessage } from "../src/lib/action-limits";
import { GENERIC_ERROR, NOT_SET_UP, publicError } from "../src/lib/public-error";

const MIN = 60_000;

test("a key gets its allowance, is refused with a wait time, and the others are not affected", () => {
  const clock = { t: 1_000_000 };
  const w = new SlidingWindow({ limit: 2, windowMs: 10 * MIN }, () => clock.t);
  assert.deepEqual(w.check("a"), { ok: true });
  clock.t += MIN;
  assert.deepEqual(w.check("a"), { ok: true });
  clock.t += MIN;
  assert.deepEqual(w.check("a"), { ok: false, retryAfterSec: 8 * 60 });
  assert.deepEqual(w.check("b"), { ok: true });
});

test("a refused action does not extend the wait, and the allowance returns as the window slides", () => {
  const clock = { t: 0 };
  const w = new SlidingWindow({ limit: 1, windowMs: 10 * MIN }, () => clock.t);
  w.check("a");
  clock.t += 5 * MIN;
  assert.equal(w.check("a").ok, false);
  clock.t += 5 * MIN;
  assert.equal(w.check("a").ok, true);
});

test("the rules: uploads are limited per user and per address, exports tightly", () => {
  const r = actionRules({});
  assert.equal(r.user.upload.limit, 60);
  assert.equal(r.user.export.limit, 5);
  assert.equal(r.ipUpload.limit, 200);
  assert.equal(actionRules({ VERBATIM_UPLOAD_PER_IP: "7" }).ipUpload.limit, 7);
  assert.equal(actionRules({ VERBATIM_UPLOAD_PER_IP: "-3" }).ipUpload.limit, 200);
  assert.equal(actionRules({ VERBATIM_UPLOAD_PER_IP: "abc" }).ipUpload.limit, 200);
});

test("the wait message says how long, in plain words", () => {
  assert.match(waitMessage(20), /moment/);
  assert.match(waitMessage(600), /10 minutes/);
});

test("our own messages pass through to the visitor", () => {
  for (const m of ["Could not save the review.", 'Could not read "a.pdf" as a PDF.', "The model declined to review this document.", "Simulated failure (mock mode only).", '"a.pdf" has no extractable text. It may be a scanned image.']) {
    assert.equal(publicError(new Error(m)), m);
  }
});

test("anything else is replaced, so internals do not reach the page", () => {
  const leaks = [
    'duplicate key value violates unique constraint "documents_pkey"',
    "401 {\"type\":\"error\",\"error\":{\"type\":\"authentication_error\",\"message\":\"invalid x-api-key\"}}",
    "connect ECONNREFUSED 10.0.0.5:5432",
    "relation \"public.usage\" does not exist",
  ];
  for (const m of leaks) assert.equal(publicError(new Error(m)), GENERIC_ERROR);
  assert.equal(publicError("a string"), GENERIC_ERROR);
  assert.equal(publicError(null), GENERIC_ERROR);
});

test("a missing model key says the site is not set up, without naming the variable", () => {
  const msg = publicError(new Error("ANTHROPIC_API_KEY is not set. Add it to .env.local."));
  assert.equal(msg, NOT_SET_UP);
  assert.doesNotMatch(msg, /ANTHROPIC/);
});
