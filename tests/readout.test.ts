import assert from "node:assert/strict";
import { test } from "node:test";
import { buildReadout, normalizationNotes } from "../src/lib/readout";

const page1 = "Intro line one\nThe Customer shall pay all fees\nwithin thirty (30) days of the invoice date.\nLast line";

test("plain exact match reports words, page and extracted lines", () => {
  const r = buildReadout([page1], "The Customer shall pay all fees within thirty (30) days of the invoice date.", 1);
  assert.equal(r.words, 14);
  assert.deepEqual(r.pages, [1, 1]);
  assert.deepEqual(r.lines, [2, 3]);
  assert.ok(r.normalized.includes("line break"));
  assert.equal(r.text, "Exact match · 14 words · p.1 · lines 2-3 · normalized: line break");
});

test("a single-line match says line, not lines, and has nothing normalized", () => {
  const r = buildReadout([page1], "shall pay all fees", 1);
  assert.deepEqual(r.lines, [2, 2]);
  assert.deepEqual(r.normalized, []);
  assert.equal(r.text, "Exact match · 4 words · p.1 · line 2");
});

test("curly apostrophes and quotes are named", () => {
  const raw = "He said “the party’s duty is clear” today.";
  const r = buildReadout([raw], "the party's duty is clear", 1);
  assert.deepEqual(r.normalized, ["curly apostrophe"]);
  assert.deepEqual(normalizationNotes("“words here”", "words here"), ["curly quotes"]);
});

test("a hyphenated line break is named separately from a plain line break", () => {
  const raw = "Either party may termi-\nnate this Agreement at any time.";
  const r = buildReadout([raw], "party may terminate this Agreement at any", 1);
  assert.deepEqual(r.normalized, ["hyphenated line break"]);
});

test("capitalization differences are named", () => {
  const r = buildReadout(["This Agreement Shall Renew Each Year."], "this agreement shall renew each year", 1);
  assert.deepEqual(r.normalized, ["capitalization"]);
});

test("extra spaces and ligatures are named", () => {
  assert.deepEqual(normalizationNotes("pay   all fees", "pay all fees"), ["extra spaces"]);
  assert.deepEqual(normalizationNotes("the oﬃce", "the office"), ["ligature"]);
});

test("a quote across a page break reports both pages and no line numbers", () => {
  const r = buildReadout(["Intro text. The Customer shall pay", "all fees within thirty days. End."], "The Customer shall pay all fees within thirty days", 1);
  assert.deepEqual(r.pages, [1, 2]);
  assert.equal(r.lines, null);
  assert.match(r.text, /pp\.1-2/);
});

test("a quote that cannot be located still reports what is known", () => {
  const r = buildReadout(["nothing here"], "completely different words entirely", 3);
  assert.equal(r.located, false);
  assert.equal(r.lines, null);
  assert.equal(r.text, "Exact match · 4 words · p.3");
});
