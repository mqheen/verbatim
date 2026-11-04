import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { categoryOf, metrics, parseCuad, quoteMatchesGold, score, type CellResult } from "../eval/cuad";

test("parses the CUAD (SQuAD 2.0) layout", () => {
  const contracts = parseCuad(JSON.parse(readFileSync("eval/fixtures/cuad-mini.json", "utf8")));
  assert.equal(contracts.length, 2);
  const c = contracts[0];
  assert.equal(c.labels.get("governing law")?.length, 1);
  assert.equal(c.labels.get("non-compete")?.length, 0, "absent clause has no spans");
  assert.equal(c.categoryNames.get("ip ownership assignment"), "Ip Ownership Assignment");
});

test("reads the category from the id, or from the question as a fallback", () => {
  assert.equal(categoryOf({ id: "ACME_2004-EX-10__Governing Law", question: "" }), "Governing Law");
  assert.equal(categoryOf({ id: "x", question: 'related to "Audit Rights" that should' }), "Audit Rights");
});

test("quote match needs most of the quote's words to be in a gold span", () => {
  const gold = ["This Agreement shall be governed by the laws of the State of Delaware."];
  assert.equal(quoteMatchesGold(["shall be governed by the laws of the State of Delaware"], gold), true);
  assert.equal(quoteMatchesGold(["Customer may audit Supplier records once per calendar year"], gold), false);
});

test("precision, recall, F1 and the claimed-vs-verified baseline", () => {
  const base = { contract: "c", itemId: "i", category: "x", quotes: [], droppedQuotes: [], quoteMatchesGold: null };
  const cells: CellResult[] = [
    { ...base, goldPresent: true, status: "found", quotes: [{ text: "q", page: 1 }], quoteMatchesGold: true }, // TP
    { ...base, goldPresent: true, status: "unsupported", droppedQuotes: ["fake"] }, // FN verified, TP claimed
    { ...base, goldPresent: false, status: "unsupported", droppedQuotes: ["fake"] }, // TN verified, FP claimed
    { ...base, goldPresent: false, status: "not_found" }, // TN
  ];
  const s = score(cells);
  assert.deepEqual([s.verified.tp, s.verified.fp, s.verified.fn, s.verified.tn], [1, 0, 1, 2]);
  assert.deepEqual([s.claimed.tp, s.claimed.fp, s.claimed.fn, s.claimed.tn], [2, 1, 0, 1]);
  assert.equal(s.verified.precision, 1);
  assert.equal(s.verified.recall, 0.5);
  assert.equal(s.quotesDropped, 2);
  assert.equal(s.unsupportedAnswers, 2);
  assert.equal(s.quoteMatchRate, 1);
  assert.equal(metrics({ tp: 0, fp: 0, fn: 0, tn: 0 }).precision, null);
});
