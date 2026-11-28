import { test } from "node:test";
import assert from "node:assert/strict";
import { answerPosition, stepAnswer } from "../src/lib/answer-nav";
import { buildHighlights, highlightCountByPage, highlightsOnPage } from "../src/lib/highlights";
import type { DocumentReview, VerifiedAnswer } from "../src/lib/types";

const items = [
  { id: "a", question: "A?" },
  { id: "b", question: "B?" },
  { id: "c", question: "C?" },
  { id: "d", question: "D?" },
];
const pages = [
  "Section 1. This Agreement is governed by the laws of Delaware.",
  "Section 2. Either party may terminate this Agreement for convenience upon notice.",
];
const answers: VerifiedAnswer[] = [
  { itemId: "a", status: "found", quotes: [{ text: "governed by the laws of Delaware", page: 1 }], droppedQuotes: [], explanation: "" },
  { itemId: "b", status: "not_found", quotes: [], droppedQuotes: [], explanation: "" },
  { itemId: "c", status: "unsupported", quotes: [], droppedQuotes: ["terminate at will at any time"], explanation: "" },
  {
    itemId: "d",
    status: "found",
    quotes: [
      { text: "may terminate this Agreement for convenience", page: 2 },
      { text: "laws of Delaware. Section 2. Either party", page: 1 },
    ],
    droppedQuotes: [],
    explanation: "",
  },
];
const review: DocumentReview = { documentName: "x.pdf", pageCount: 2, answers, usage: { model: "m", inputTokens: 0, outputTokens: 0, costUsd: null, latencyMs: 0 } };

test("only verified quotes become highlights, numbered by question", () => {
  const set = buildHighlights(review, items, pages);
  assert.deepEqual(
    set.placed.map((h) => [h.itemId, h.number, h.quoteIndex]),
    [
      ["a", 1, 0],
      ["d", 4, 0],
      ["d", 4, 1],
    ],
  );
  assert.equal(set.unplaced.length, 0);
  // the quote across the page break covers both pages
  assert.deepEqual(set.placed[2].ranges.map((r) => r.page), [1, 2]);
  const r = set.placed[0].ranges[0];
  assert.equal(pages[0].slice(r.start, r.end), "governed by the laws of Delaware");
});

test("highlights on a page mark the selected question as active", () => {
  const set = buildHighlights(review, items, pages);
  const p1 = highlightsOnPage(set, 1, "d");
  assert.deepEqual(
    p1.map((h) => [h.itemId, h.active]),
    [
      ["a", false],
      ["d", true],
    ],
  );
  assert.deepEqual([...highlightCountByPage(set)], [
    [1, 2],
    [2, 1],
  ]);
});

test("a quote that can't be placed is reported, not dropped silently", () => {
  const odd = { ...review, answers: [{ ...answers[0], quotes: [{ text: "not on any page at all here", page: 1 }] }] };
  const set = buildHighlights(odd, items, pages);
  assert.equal(set.placed.length, 0);
  assert.equal(set.unplaced[0].itemId, "a");
});

test("stepping through answers, with and without skipping not-in-document", () => {
  assert.equal(stepAnswer(items, answers, "a", 1, false), "b");
  assert.equal(stepAnswer(items, answers, "a", 1, true), "c");
  assert.equal(stepAnswer(items, answers, "c", -1, true), "a");
  assert.equal(stepAnswer(items, answers, "d", 1, false), null);
  assert.equal(stepAnswer(items, answers, "a", -1, false), null);
  assert.equal(stepAnswer(items, answers, "zzz", 1, false), null);
  assert.deepEqual(answerPosition(items, answers, "c", false), { index: 3, total: 4 });
  assert.deepEqual(answerPosition(items, answers, "c", true), { index: 2, total: 3 });
  assert.deepEqual(answerPosition(items, answers, "b", true), { index: null, total: 3 });
});
