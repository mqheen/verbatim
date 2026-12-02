import assert from "node:assert/strict";
import { test } from "node:test";
import { planCall } from "../scripts/make-saved-results";
import { buildHomePreview } from "../src/lib/home-preview";
import { SAVED } from "../src/lib/saved-results";
import { DocumentIndex } from "../src/lib/verify";

// The home page preview must be a real answer from a saved review and nothing else.

test("the preview is built from the saved review: its quote is verified on its page, and the highlight sits on that quote", () => {
  const p = buildHomePreview(SAVED, "sample-research-paper.pdf", "compute");
  assert.ok(p);
  const entry = SAVED.entries["sample-research-paper.pdf"];
  const answer = entry.review.answers.find((a) => a.itemId === "compute")!;
  assert.equal(answer.status, "found");
  assert.equal(p.quote, answer.quotes[0].text);
  assert.equal(p.page, answer.quotes[0].page);
  assert.equal(p.question, entry.items.find((i) => i.id === "compute")!.question);
  // the quote check agrees, with the same page
  assert.deepEqual(new DocumentIndex(entry.pages).check(p.quote), { ok: true, page: p.page });
  // the highlight covers the quote's words, inside the excerpt
  const marked = p.ranges.map(([a, b]) => p.excerpt.slice(a, b)).join(" ");
  const words = (t: string) => t.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(" ");
  assert.equal(words(marked), words(p.quote));
  // the match details are the app's own, and the saved date and model are the real run's
  assert.match(p.readout, /^Exact match/);
  assert.equal(p.savedDate, "2 Dec 2026");
  assert.equal(p.model, "claude-sonnet-5-5");
  assert.equal(p.credit?.license, "CC BY 4.0");
});

test("the excerpt does not stop in the middle of a word", () => {
  const p = buildHomePreview(SAVED, "sample-research-paper.pdf", "compute")!;
  const entry = SAVED.entries["sample-research-paper.pdf"];
  const lastWord = p.excerpt.split(" ").pop()!;
  assert.ok(entry.pages[p.page - 1].includes(lastWord), `"${lastWord}" is a whole word of the page`);
});

test("no preview is made for an answer that was not found, or a sample or question that does not exist", () => {
  assert.equal(buildHomePreview(SAVED, "sample-research-paper.pdf", "code_available"), null); // not in the document
  assert.equal(buildHomePreview(SAVED, "nope.pdf", "compute"), null);
  assert.equal(buildHomePreview(SAVED, "sample-research-paper.pdf", "no_such_question"), null);
});

test("a fictional sample's preview has no credit", () => {
  const p = buildHomePreview(SAVED, "sample-services-agreement.pdf", "renewal");
  assert.ok(p);
  assert.equal(p.credit, null);
});

test("the research paper entry was dated and priced on its own, and is all verified", () => {
  const e = SAVED.entries["sample-research-paper.pdf"];
  assert.ok(e.generatedAt && e.generatedAt > SAVED.generatedAt);
  assert.ok((e.review.usage.costUsd ?? 1) <= 0.1, "the run stayed under the $0.10 cap");
  assert.equal(e.review.answers.filter((a) => a.status === "unsupported").length, 0);
});

// ---- the cost cap for the one real run -------------------------------------------------

test("planCall keeps the worst case under the cap, and refuses when there is no room", () => {
  const ok = planCall("claude-sonnet-5-5", 20_000, 0.1);
  assert.ok(!("error" in ok));
  if ("error" in ok) return;
  assert.ok(ok.worstCaseUsd <= 0.1 + 1e-9);
  assert.ok(ok.maxTokens >= 4000);
  const tooBig = planCall("claude-sonnet-5-5", 58_637, 0.1); // the paper: the input alone leaves too little room
  assert.ok("error" in tooBig);
  assert.ok("error" in planCall("claude-unknown-9", 1000, 0.1), "no price, no call");
});

test("planCall counts two characters a token, which the paper (about 2.04) needs", () => {
  const plan = planCall("claude-sonnet-5-5", 10_000, 1);
  assert.ok(!("error" in plan));
  if ("error" in plan) return;
  assert.equal(plan.inputTokens, 10_000 / 2 + 2500);
});
