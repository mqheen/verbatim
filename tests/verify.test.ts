import { test } from "node:test";
import assert from "node:assert/strict";
import { DocumentIndex, normalize } from "../src/lib/verify";

test("normalize makes formatting differences disappear but keeps words", () => {
  assert.equal(normalize("the “Agreement”"), normalize('the "Agreement"'));
  assert.equal(normalize("sixty (60) days’ prior\n written   notice"), normalize("sixty (60) days' prior written notice"));
  assert.equal(normalize("termi-\nnation for convenience"), normalize("termination for convenience"));
  assert.equal(normalize("a non-\ncompete clause"), normalize("a non-compete clause"));
  assert.notEqual(normalize("ninety (90) days"), normalize("sixty (60) days"));
});

test("finds an exact quote and reports its page", () => {
  const index = new DocumentIndex([
    "Page one talks about fees and payment terms in detail.",
    "Either party may terminate this Agreement for convenience upon sixty (60) days’ notice.",
  ]);
  const r = index.check("Either party may terminate this Agreement for convenience upon sixty (60) days' notice.");
  assert.deepEqual(r, { ok: true, page: 2 });
});

test("finds a quote that crosses a page break", () => {
  const index = new DocumentIndex(["The term lasts for two", "years and then renews automatically."]);
  const r = index.check("The term lasts for two years and then renews");
  assert.deepEqual(r, { ok: true, page: 1 });
});

test("rejects paraphrases, ellipses, and very short quotes", () => {
  const index = new DocumentIndex(["Either party may terminate this Agreement for convenience upon sixty (60) days notice."]);
  assert.deepEqual(index.check("Either party can end this Agreement for convenience with sixty days notice"), {
    ok: false,
    reason: "not_in_document",
  });
  assert.deepEqual(index.check("Either party may terminate ... sixty (60) days notice"), { ok: false, reason: "has_ellipsis" });
  assert.deepEqual(index.check("this Agreement"), { ok: false, reason: "too_short" });
});

test("a changed number is caught", () => {
  const index = new DocumentIndex(["notice of non-renewal at least ninety (90) days before the end of the term"]);
  assert.equal(index.check("notice of non-renewal at least thirty (30) days before the end").ok, false);
  assert.equal(index.check("notice of non-renewal at least ninety (90) days before the end").ok, true);
});
