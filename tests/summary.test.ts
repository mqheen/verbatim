import { test } from "node:test";
import assert from "node:assert/strict";
import { countStatuses, countsText, matchCount, matchesFilter, searchableText, visibleItems } from "../src/lib/summary";
import { firstCell, nextCell } from "../src/lib/grid-nav";
import type { DocumentReview, VerifiedAnswer } from "../src/lib/types";

const found: VerifiedAnswer = {
  itemId: "law",
  status: "found",
  quotes: [{ text: "governed by the laws of the State of Delaware", page: 2 }],
  droppedQuotes: [],
  explanation: "Delaware law applies.",
};
const absent: VerifiedAnswer = { itemId: "insurance", status: "not_found", quotes: [], droppedQuotes: [], explanation: "No insurance clause." };
const thrown: VerifiedAnswer = {
  itemId: "audit",
  status: "unsupported",
  quotes: [],
  droppedQuotes: ["Buyer may audit the books quarterly"],
  explanation: "The buyer has quarterly audit rights.",
};

function review(answers: VerifiedAnswer[]): DocumentReview {
  return { documentName: "d.pdf", pageCount: 2, answers, usage: { model: "m", inputTokens: 0, outputTokens: 0, costUsd: null, latencyMs: 0 } };
}

const items = [
  { id: "law", question: "Which law?" },
  { id: "insurance", question: "Insurance?" },
  { id: "audit", question: "Audit rights?" },
];

test("counts and the summary chip text", () => {
  const c = countStatuses(review([found, absent, thrown, absent]));
  assert.deepEqual(c, { found: 1, not_found: 2, unsupported: 1 });
  assert.equal(countsText(c), "1 found · 2 not in document · 1 thrown out");
});

test("search never matches a thrown-out answer's explanation or rejected quotes", () => {
  assert.equal(searchableText(thrown), "");
  assert.equal(matchesFilter(thrown, "all", "quarterly"), false);
  assert.equal(matchesFilter(thrown, "all", "audit the books"), false);
  // but the thrown-out filter itself still lists it
  assert.equal(matchesFilter(thrown, "unsupported", ""), true);
});

test("search matches verified quotes and explanations, ignoring case and spacing", () => {
  assert.equal(matchesFilter(found, "all", "state of  DELAWARE"), true);
  assert.equal(matchesFilter(found, "all", "law applies"), true);
  assert.equal(matchesFilter(absent, "all", "insurance clause"), true);
  assert.equal(matchesFilter(found, "not_found", "delaware"), false);
  assert.equal(matchesFilter(undefined, "all", ""), false);
});

test("visibleItems hides questions with no matching answer only while filtering", () => {
  const reviews = [review([found, absent, thrown])];
  assert.deepEqual(visibleItems(items, reviews, "all", "").map((i) => i.id), ["law", "insurance", "audit"]);
  assert.deepEqual(visibleItems(items, reviews, "found", "").map((i) => i.id), ["law"]);
  assert.deepEqual(visibleItems(items, reviews, "all", "delaware").map((i) => i.id), ["law"]);
  assert.deepEqual(visibleItems(items, reviews, "unsupported", "").map((i) => i.id), ["audit"]);
  assert.equal(matchCount(reviews, "all", ""), 3);
  assert.equal(matchCount(reviews, "all", "quarterly"), 0);
});

test("grid navigation skips empty cells and stops at edges", () => {
  // row 1 is a failed document with no cells
  const has = (r: number, c: number) => r !== 1 && !(r === 2 && c === 0);
  assert.deepEqual(nextCell({ row: 0, col: 0 }, "ArrowRight", 3, 3, has), { row: 0, col: 1 });
  assert.equal(nextCell({ row: 0, col: 2 }, "ArrowRight", 3, 3, has), null);
  assert.deepEqual(nextCell({ row: 0, col: 1 }, "ArrowDown", 3, 3, has), { row: 2, col: 1 });
  assert.equal(nextCell({ row: 0, col: 0 }, "ArrowDown", 3, 3, has), null);
  assert.deepEqual(nextCell({ row: 2, col: 2 }, "Home", 3, 3, has), { row: 2, col: 1 });
  assert.deepEqual(nextCell({ row: 0, col: 0 }, "End", 3, 3, has), { row: 0, col: 2 });
  assert.equal(nextCell({ row: 0, col: 0 }, "Enter", 3, 3, has), null);
  assert.deepEqual(firstCell(3, 3, (r) => r === 2), { row: 2, col: 0 });
  assert.equal(firstCell(3, 3, () => false), null);
});
