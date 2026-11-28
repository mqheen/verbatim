import assert from "node:assert/strict";
import { test } from "node:test";
import { answerRow, cleanTitle, counts, defaultTitle, documentToReview, mergeChecklistItems, pdfPath, reviewStatus, rowToAnswer } from "../src/lib/saved-review";
import type { VerifiedAnswer } from "../src/lib/types";

const pages = ["Intro\nEither party may terminate this Agreement for convenience upon sixty days notice.\nEnd"];
const found: VerifiedAnswer = { itemId: "term", status: "found", quotes: [{ text: "Either party may terminate this Agreement for convenience", page: 1 }], droppedQuotes: ["made up words that are not there"], explanation: "Either side may leave." };

test("a stored answer keeps its verified quotes, and carries a readout computed from the page text", () => {
  const row = answerRow("u1", "d1", found, pages);
  assert.equal(row.user_id, "u1");
  assert.equal(row.document_id, "d1");
  assert.equal(row.status, "found");
  assert.deepEqual(row.quotes, found.quotes);
  assert.equal(row.readout.length, 1);
  assert.match(row.readout[0].text, /^Exact match · 8 words · p\.1 · line 2/);
});

test("a thrown-out answer's explanation is never stored", () => {
  const thrown: VerifiedAnswer = { itemId: "x", status: "unsupported", quotes: [], droppedQuotes: ["invented text that is absent"], explanation: "An invented claim." };
  const row = answerRow("u1", "d1", thrown, pages);
  assert.equal(row.explanation, "");
  assert.deepEqual(row.dropped_quotes, ["invented text that is absent"]);
  assert.deepEqual(row.readout, []);
});

test("rows come back as the answers the page already shows", () => {
  const back = rowToAnswer({ item_id: "term", status: "found", quotes: found.quotes, dropped_quotes: found.droppedQuotes, explanation: "e" });
  assert.deepEqual(back, { itemId: "term", status: "found", quotes: found.quotes, droppedQuotes: found.droppedQuotes, explanation: "e" });
  const review = documentToReview({ file_name: "a.pdf", page_count: 3 }, [{ item_id: "term", status: "not_found", quotes: [], dropped_quotes: [], explanation: "" }], { model: "m", costUsd: 0.01 });
  assert.equal(review.documentName, "a.pdf");
  assert.equal(review.pageCount, 3);
  assert.equal(review.usage.costUsd, 0.01);
  assert.equal(review.usage.inputTokens, 0);
});

test("files are stored under the owner's folder", () => {
  assert.equal(pdfPath("U", "R", "D"), "U/R/D.pdf");
});

test("new questions are added to the review's checklist once", () => {
  const snap = { id: "c", name: "C", description: "", items: [{ id: "a", question: "A?" }] };
  const merged = mergeChecklistItems(snap, [{ id: "a", question: "A?" }, { id: "b", question: "B?" }]);
  assert.deepEqual(merged.items.map((i) => i.id), ["a", "b"]);
  assert.deepEqual(mergeChecklistItems(merged, [{ id: "b", question: "B?" }]).items.length, 2);
});

test("counts, status and titles", () => {
  assert.deepEqual(counts([{ status: "found" }, { status: "found" }, { status: "not_found" }, { status: "unsupported" }]), { found: 2, not_found: 1, unsupported: 1 });
  assert.equal(reviewStatus([]), "running");
  assert.equal(reviewStatus(["done", "done"]), "done");
  assert.equal(reviewStatus(["done", "error"]), "partial");
  assert.equal(reviewStatus(["error"]), "error");
  assert.equal(defaultTitle(["lease.pdf"]), "lease.pdf");
  assert.equal(defaultTitle(["a.pdf", "b.pdf", "c.pdf"]), "a.pdf and 2 more");
  assert.equal(defaultTitle([]), "Review");
  assert.equal(defaultTitle(["x".repeat(500)]).length, 200);
  assert.equal(cleanTitle("  My   review "), "My review");
  assert.equal(cleanTitle(""), null);
  assert.equal(cleanTitle("x".repeat(201)), null);
  assert.equal(cleanTitle(5), null);
});
