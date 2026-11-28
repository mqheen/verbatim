import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCsv, csvCellValue, nothingInDocument, oneLine, showExplanation, STATUS_LABELS } from "../src/lib/display";
import type { DocumentReview, VerifiedAnswer } from "../src/lib/types";

const found: VerifiedAnswer = {
  itemId: "governing_law",
  status: "found",
  quotes: [{ text: "This Agreement is governed by\n the laws of   the State of Delaware.", page: 3 }],
  droppedQuotes: [],
  explanation: "Delaware law governs.",
};
const notFound: VerifiedAnswer = { itemId: "insurance", status: "not_found", quotes: [], droppedQuotes: [], explanation: "No insurance clause." };
const unsupported: VerifiedAnswer = {
  itemId: "audit_rights",
  status: "unsupported",
  quotes: [],
  droppedQuotes: ["An invented audit clause that is not there."],
  explanation: "The buyer may audit records.",
};

function review(answers: VerifiedAnswer[]): DocumentReview {
  return {
    documentName: "doc.pdf",
    pageCount: 1,
    answers,
    usage: { model: "mock", inputTokens: 0, outputTokens: 0, costUsd: null, latencyMs: 0 },
  };
}

test("oneLine collapses line breaks and repeated spaces", () => {
  assert.equal(oneLine("  a\n\tb   c\r\nd  "), "a b c d");
});

test("the not_found label is 'Not in document'", () => {
  assert.equal(STATUS_LABELS.not_found, "Not in document");
  assert.equal(csvCellValue(notFound), "Not in document");
  assert.equal(csvCellValue(unsupported), "Thrown out");
  assert.equal(csvCellValue(undefined), "");
});

test("CSV quotes are on one line with their page", () => {
  assert.equal(csvCellValue(found), 'p.3: "This Agreement is governed by the laws of the State of Delaware."');
});

test("buildCsv escapes quotes and has no line breaks inside cells", () => {
  const csv = buildCsv(
    [
      { id: "governing_law", question: "Which law governs?" },
      { id: "insurance", question: "Insurance?" },
    ],
    [
      ["a.pdf", review([found, notFound])],
      ["b.pdf", null],
    ],
  );
  const lines = csv.split("\n");
  assert.equal(lines.length, 3);
  assert.equal(lines[0], '"document","Which law governs?","Insurance?"');
  assert.equal(lines[1], '"a.pdf","p.3: ""This Agreement is governed by the laws of the State of Delaware.""","Not in document"');
  assert.equal(lines[2], '"b.pdf","",""');
});

test("nothingInDocument is true only when every answer is not_found", () => {
  assert.equal(nothingInDocument(review([notFound, { ...notFound, itemId: "x" }])), true);
  assert.equal(nothingInDocument(review([notFound, found])), false);
  assert.equal(nothingInDocument(review([notFound, unsupported])), false);
  assert.equal(nothingInDocument(review([])), false);
});

test("explanations of thrown-out answers are never shown", () => {
  assert.equal(showExplanation(found), true);
  assert.equal(showExplanation(notFound), true);
  assert.equal(showExplanation(unsupported), false);
  assert.equal(showExplanation({ ...found, explanation: "  \n " }), false);
});
