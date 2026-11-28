import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeReview, pendingItems } from "../src/lib/ask-more";
import { compareRow, type CompareCell } from "../src/lib/compare";
import { citation } from "../src/lib/display";
import { DocumentIndex } from "../src/lib/verify";
import { filesToKeep, parseSession, SESSION_VERSION } from "../src/lib/session-store";
import type { DocumentReview } from "../src/lib/types";

const usage = (n: number, cost: number | null) => ({ model: "m", inputTokens: n, outputTokens: n, costUsd: cost, latencyMs: n });
const review = (ids: string[], u = usage(10, 0.01)): DocumentReview => ({
  documentName: "a.pdf",
  pageCount: 2,
  answers: ids.map((itemId) => ({ itemId, status: "not_found" as const, quotes: [], droppedQuotes: [], explanation: "" })),
  usage: u,
});

test("pendingItems lists the questions a review has no answer for", () => {
  const items = [{ id: "a", question: "A?" }, { id: "b", question: "B?" }, { id: "c", question: "C?" }];
  assert.deepEqual(pendingItems(items, review(["a", "c"])).map((i) => i.id), ["b"]);
  assert.deepEqual(pendingItems(items, review(["a", "b", "c"])), []);
});

test("mergeReview adds the new answers and adds up usage", () => {
  const merged = mergeReview(review(["a"]), review(["b"], usage(5, 0.02)));
  assert.deepEqual(merged.answers.map((a) => a.itemId), ["a", "b"]);
  assert.equal(merged.usage.inputTokens, 15);
  assert.ok(Math.abs((merged.usage.costUsd ?? 0) - 0.03) < 1e-9);
  assert.equal(merged.usage.latencyMs, 15);
});

test("mergeReview lets a new answer replace an old one, and an unknown price stays unknown", () => {
  const merged = mergeReview(review(["a", "b"]), review(["b"], usage(5, null)));
  assert.equal(merged.answers.filter((a) => a.itemId === "b").length, 1);
  assert.equal(merged.usage.costUsd, null);
});

const found = (text: string, page = 1): CompareCell => ({ status: "found", text, page });
const none: CompareCell = { status: "not_found", text: null, page: null };

test("the same quote in every document is the same text", () => {
  const r = compareRow([found("within sixty (60) days"), found("Within sixty (60) days.")]);
  assert.equal(r.kind, "same");
  assert.ok(r.words.every((w) => w!.every((x) => !x.differs)));
});

test("different numbers are flagged in both quotes, and only those words", () => {
  const r = compareRow([found("notice within sixty (60) days"), found("notice within ninety (90) days")]);
  assert.equal(r.kind, "different");
  assert.deepEqual(r.words[0]!.filter((w) => w.differs).map((w) => w.text), ["sixty", "(60)"]);
  assert.deepEqual(r.words[1]!.filter((w) => w.differs).map((w) => w.text), ["ninety", "(90)"]);
});

test("a quote in some documents only is partial, and thrown out or missing cells have no words", () => {
  const r = compareRow([found("notice within sixty days"), none, { status: "unsupported", text: null, page: null }]);
  assert.equal(r.kind, "partial");
  assert.equal(r.words[1], null);
  assert.equal(r.words[2], null);
  assert.equal(compareRow([none, none]).kind, "none");
});

test("citation formats file, page and a one-line quote", () => {
  assert.equal(citation("Services Agreement.pdf", 2, 'Neither party\nmay  assign "this"'), 'Services Agreement.pdf, p. 2: "Neither party may assign "this""');
});

test("the PDFs are kept only when they all fit the budget", () => {
  const f = { a: { size: 6 }, b: { size: 5 } };
  assert.deepEqual(Object.keys(filesToKeep(f, 12)), ["a", "b"]);
  assert.deepEqual(filesToKeep(f, 10), {});
});

test("parseSession accepts a well-formed record and rejects anything else", () => {
  const good = {
    v: SESSION_VERSION,
    savedAt: 1,
    checklist: { id: "c", name: "C", description: "", items: [{ id: "a", question: "A?" }] },
    results: { "a.pdf": { review: review(["a"]), pages: ["x"], timings: { extractMs: 1, modelMs: 1, checkMs: 1, totalMs: 3 } } },
    files: {},
  };
  assert.ok(parseSession(good));
  assert.equal(parseSession({ ...good, v: 99 }), null);
  assert.equal(parseSession({ ...good, results: {} }), null);
  assert.equal(parseSession({ ...good, results: { "a.pdf": { review: { answers: "no" }, pages: [], timings: {} } } }), null);
  assert.equal(parseSession(null), null);
  assert.equal(parseSession("nope"), null);
});

import { collapseForDisplay } from "../src/lib/excerpt";

test("collapsing line breaks and spaces keeps a highlight on the same words", () => {
  const raw = "The initial term\nbegins on the   Effective Date and continues\nfor two years.\nThereafter, this Agreement\nshall renew.";
  const start = raw.indexOf("Thereafter");
  const end = raw.indexOf("renew") + "renew".length;
  const c = collapseForDisplay(raw, [[start, end]]);
  assert.equal(c.text, "The initial term begins on the Effective Date and continues for two years. Thereafter, this Agreement shall renew.");
  assert.equal(c.text.slice(c.ranges[0][0], c.ranges[0][1]), "Thereafter, this Agreement\nshall renew".replace(/\s+/g, " "));
});

test("a range that begins or ends inside whitespace is trimmed to the words", () => {
  const raw = "alpha  beta\n\ngamma";
  const c = collapseForDisplay(raw, [[5, 13]]); // from the spaces after alpha to the break before gamma
  assert.equal(c.text, "alpha beta gamma");
  assert.equal(c.text.slice(c.ranges[0][0], c.ranges[0][1]), "beta");
});

test("collapsing leaves leading whitespace out and handles empty input", () => {
  assert.equal(collapseForDisplay("\n\n  hello", []).text, "hello");
  assert.deepEqual(collapseForDisplay("", [[0, 0]]), { text: "", ranges: [] });
});

import { findSaved, formatSavedDate, SAVED, type SavedResults } from "../src/lib/saved-results";
import { SAMPLES } from "../src/lib/samples";
import { getTemplate } from "../src/lib/templates";

test("the saved results in the repo match each sample's current checklist and are all verified", () => {
  for (const s of SAMPLES) {
    const t = getTemplate(s.template)!;
    const e = findSaved(SAVED, s.file, t.items);
    assert.ok(e, `saved results for ${s.file} no longer match the ${t.name} checklist; run scripts/make-saved-results.ts`);
    // every kept quote is really in the saved page text
    const index = new DocumentIndex(e.pages);
    for (const a of e.review.answers.filter((x) => x.status === "found")) {
      assert.ok(a.quotes.length > 0);
      for (const q of a.quotes) assert.deepEqual(index.check(q.text), { ok: true, page: q.page });
    }
  }
});

test("saved results are not used if the checklist changed", () => {
  const data: SavedResults = {
    version: 1,
    generatedAt: "2026-11-28T22:05:19.304Z",
    model: "m",
    entries: { "a.pdf": { templateId: "t", items: [{ id: "x", question: "X?" }], review: {} as never, pages: [] } },
  };
  assert.ok(findSaved(data, "a.pdf", [{ id: "x", question: "X?" }]));
  assert.equal(findSaved(data, "a.pdf", [{ id: "x", question: "Changed?" }]), null);
  assert.equal(findSaved(data, "a.pdf", [{ id: "x", question: "X?" }, { id: "y", question: "Y?" }]), null);
  assert.equal(findSaved(data, "b.pdf", [{ id: "x", question: "X?" }]), null);
});

test("the saved date reads the same everywhere", () => {
  assert.equal(formatSavedDate("2026-11-28T22:05:19.304Z"), "28 Nov 2026");
  assert.equal(formatSavedDate("2026-01-05T00:00:00Z"), "5 Jan 2026");
  assert.equal(formatSavedDate("junk"), "junk");
});
