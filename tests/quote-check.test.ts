import assert from "node:assert/strict";
import { test } from "node:test";
import { buildQuoteCheck, changeANumber, checkQuote, excerptLines } from "../src/lib/quote-check";
import { SAVED } from "../src/lib/saved-results";
import { DocumentIndex } from "../src/lib/verify";

// The hero's quote check: every verdict is the real check's, and the presets come from the saved review.

const FILE = "sample-research-paper.pdf";
const entry = SAVED.entries[FILE];
const setup = buildQuoteCheck(SAVED, FILE, "limitations")!;
const index = new DocumentIndex(entry.pages);
const byLabel = (label: string) => setup.presets.find((p) => p.label === label)!.quote;

test("the real-quote preset is the saved review's own first quote, and the check verifies it on its page", () => {
  const answer = entry.review.answers.find((a) => a.itemId === "limitations")!;
  assert.equal(answer.status, "found");
  assert.equal(byLabel("A real quote"), answer.quotes[0].text);
  assert.deepEqual(index.check(byLabel("A real quote")), { ok: true, page: answer.quotes[0].page });
});

test("the four presets are in order, and each gets the verdict it is meant to show from the real check", () => {
  assert.deepEqual(setup.presets.map((p) => p.label), ["A real quote", "One number changed", "Different capitals", "Too short"]);
  assert.equal(index.check(byLabel("A real quote")).ok, true);
  const changed = index.check(byLabel("One number changed"));
  assert.deepEqual(changed, { ok: false, reason: "not_in_document" });
  assert.equal(index.check(byLabel("Different capitals")).ok, true, "capitals are ignored by the check");
  assert.deepEqual(index.check(byLabel("Too short")), { ok: false, reason: "too_short" });
});

test("the number-changed preset differs from the real quote only in one number", () => {
  const real = byLabel("A real quote");
  const changed = byLabel("One number changed");
  assert.notEqual(changed, real);
  assert.equal(changed.length, real.length);
  const diffs = [...real].flatMap((c, i) => (c === changed[i] ? [] : [i]));
  assert.equal(diffs.length, 1);
  assert.match(real[diffs[0]], /\d/);
  assert.match(changed[diffs[0]], /\d/);
});

test("the first verdict, worked out for the page's first view, is the real check's verdict", () => {
  const live = checkQuote(entry.pages, index, byLabel("A real quote"));
  assert.deepEqual(setup.initial, live);
  assert.ok(setup.initial.ok && setup.initial.page === 9 && /^Exact match/.test(setup.initial.readout));
});

test("any quote from the paper is verified with its own page, and invented text is thrown out", () => {
  const compute = entry.review.answers.find((a) => a.itemId === "compute")!.quotes[0];
  const v = checkQuote(entry.pages, index, compute.text);
  assert.ok(v && v.ok);
  assert.equal(v.page, compute.page);
  const gone = checkQuote(entry.pages, index, "The authors report that every model was trained on a single laptop in an afternoon.");
  assert.deepEqual(gone, { ok: false, reason: "Searched every page. This text is not in the document." });
  assert.equal(checkQuote(entry.pages, index, "   "), null);
  assert.deepEqual(checkQuote(entry.pages, index, "Our experiments ... pretrained on"), { ok: false, reason: "Contains an ellipsis, so it was not searched for." });
});

test("the page excerpt is two or three lines, holds the whole quote when it fits, and marks exactly its words", () => {
  const v = checkQuote(entry.pages, index, byLabel("A real quote"))!;
  assert.ok(v.ok && v.excerpt);
  const lines = v.excerpt.text.split("\n");
  assert.ok(lines.length >= 2 && lines.length <= 3, `${lines.length} lines`);
  const marked = v.excerpt.ranges.map(([a, b]) => v.excerpt!.text.slice(a, b)).join(" ");
  const words = (t: string) => t.toLowerCase().replace(/-\s+/g, "").match(/[\p{L}\p{N}]+/gu)?.join(" ");
  assert.equal(words(marked), words(byLabel("A real quote")));
});

test("excerptLines: context before and after a short match, up to three lines", () => {
  const page = "line one\nline two has the match here\nline three\nline four";
  const start = page.indexOf("has the match");
  const e = excerptLines(page, start, start + "has the match".length);
  assert.equal(e.text, "line one\nline two has the match here\nline three");
  assert.equal(e.text.slice(e.ranges[0][0], e.ranges[0][1]), "has the match");
});

test("excerptLines: a match on the first or last line borrows context from the other side", () => {
  const page = "alpha beta\ngamma\ndelta\nepsilon";
  const first = excerptLines(page, 0, 5);
  assert.equal(first.text, "alpha beta\ngamma\ndelta");
  const lastAt = page.indexOf("epsilon");
  const last = excerptLines(page, lastAt, lastAt + 7);
  assert.equal(last.text, "gamma\ndelta\nepsilon");
});

test("excerptLines: a match longer than three lines shows its first three, and blank lines are skipped", () => {
  const page = "a a\n\nb b\nc c\nd d\ne e";
  const e = excerptLines(page, 0, page.length);
  assert.equal(e.text, "a a\nb b\nc c");
  assert.equal(e.ranges.length, 3);
  assert.deepEqual(excerptLines(page, 100, 120), { text: "", ranges: [] });
});

test("changeANumber only returns a change the check really rejects, and null when there is no number", () => {
  const real = byLabel("A real quote");
  const changed = changeANumber(real, index)!;
  assert.equal(index.check(changed).ok, false);
  assert.equal(changeANumber("a quote without any digits in it at all", index), null);
});

test("no setup is made from an answer that was not found, or a sample or question that is not there", () => {
  assert.equal(buildQuoteCheck(SAVED, FILE, "code_available"), null);
  assert.equal(buildQuoteCheck(SAVED, "nope.pdf", "limitations"), null);
  assert.equal(buildQuoteCheck(SAVED, FILE, "no_such_question"), null);
});
