import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getDocumentProxy } from "unpdf";
import { locateQuote, normalizeWithMap, pageTextFromItems, rangeToItems, type TextItemLike } from "../src/lib/locate";
import { pdfToPages } from "../src/lib/pdf";
import { DocumentIndex, normalize } from "../src/lib/verify";

// Raw text cut out by a located range, for readable assertions.
function cut(pages: string[], quote: string): string[] {
  const ranges = locateQuote(pages, quote);
  assert.ok(ranges, `could not locate ${JSON.stringify(quote)}`);
  return ranges.map((r) => pages[r.page - 1].slice(r.start, r.end));
}

test("normalizeWithMap gives exactly the same text as normalize()", () => {
  const samples = [
    "the “Agreement”",
    "sixty (60) days’ prior\n written   notice",
    "termi-\nnation for convenience",
    "a non-\ncompete clause",
    "a-\nb-\nc and x-y-z",
    "The ﬁnal ﬁling, the ﬀ and ﬃ ligatures",
    "  leading and trailing \n ",
    "soft­hyphen and zero​width and ﻿BOM",
    "em — en – minus − dashes",
    "café and café and ①②",
    "İstanbul and ΟΔΟΣ ΚΑΙ",
    "emoji 😀 and 𝐁𝐨𝐥𝐝 math letters",
    "non breaking spaces",
    "",
  ];
  for (const s of samples) {
    const m = normalizeWithMap(s);
    assert.ok(m, JSON.stringify(s));
    assert.equal(m.text, normalize(s), JSON.stringify(s));
    assert.equal(m.starts.length, m.text.length);
  }
});

test("a ligature expands to several characters that all map back to it", () => {
  const raw = "the ﬁnal fee";
  const m = normalizeWithMap(raw)!;
  assert.equal(m.text, "the final fee");
  const f = m.text.indexOf("fi");
  // both "f" and "i" come from the single ligature character at raw index 4
  assert.deepEqual([m.starts[f], m.ends[f]], [4, 5]);
  assert.deepEqual([m.starts[f + 1], m.ends[f + 1]], [4, 5]);
});

test("locates a quote whose document text uses a ligature", () => {
  const pages = ["Intro text.", "Fees. The ﬁnal ﬁling fee is due within thirty days of invoice."];
  const quote = "The final filing fee is due within thirty days";
  assert.deepEqual(new DocumentIndex(pages).check(quote), { ok: true, page: 2 });
  assert.deepEqual(cut(pages, quote), ["The ﬁnal ﬁling fee is due within thirty days"]);
});

test("locates a quote that starts with a curly quote mark", () => {
  const pages = ["Definitions. “Confidential Information” means any non-public information disclosed by a party."];
  const quote = '"Confidential Information" means any non-public information';
  assert.equal(new DocumentIndex(pages).check(quote).ok, true);
  assert.deepEqual(cut(pages, quote), ["“Confidential Information” means any non-public information"]);
});

test("locates across line-break hyphens and spacing", () => {
  const pages = ["Either party may termi-\nnate this Agreement   for\nconvenience upon notice."];
  assert.deepEqual(cut(pages, "Either party may terminate this Agreement for convenience"), [
    "Either party may termi-\nnate this Agreement   for\nconvenience",
  ]);
});

test("a quote across a page break gives one range per page", () => {
  const pages = ["Section 9. Either party may terminate this", "Agreement upon sixty days notice. Section 10."];
  const ranges = locateQuote(pages, "may terminate this Agreement upon sixty days notice")!;
  assert.deepEqual(ranges.map((r) => r.page), [1, 2]);
  assert.deepEqual(cut(pages, "may terminate this Agreement upon sixty days notice"), ["may terminate this", "Agreement upon sixty days notice"]);
});

test("finds the same occurrence verify.ts found", () => {
  const pages = ["Nothing here.", "The term is twelve months from signing.", "The term is twelve months from signing."];
  const quote = "The term is twelve months from signing.";
  const check = new DocumentIndex(pages).check(quote);
  assert.deepEqual(check, { ok: true, page: 2 });
  assert.equal(locateQuote(pages, quote)![0].page, 2);
});

test("returns null for a quote that is not in the document", () => {
  assert.equal(locateQuote(["The term is twelve months."], "The term is twenty-four months."), null);
});

test("rangeToItems splits a range across text items and skips the end-of-line", () => {
  const items: TextItemLike[] = [
    { str: "Hello wor", hasEOL: true },
    { str: "", hasEOL: false },
    { str: "ld again", hasEOL: false },
  ];
  const text = pageTextFromItems(items);
  assert.equal(text, "Hello wor\nld again");
  const start = text.indexOf("wor");
  assert.deepEqual(rangeToItems(items, start, text.indexOf(" again")), [
    { index: 0, from: 6, to: 9 },
    { index: 2, from: 0, to: 2 },
  ]);
});

// The browser highlights by mapping server page offsets onto pdf.js text
// items. That only works if the server's page text is built from the items in
// exactly this way, so check it on the real sample PDFs.
for (const file of ["samples/sample-services-agreement.pdf", "samples/sample-privacy-policy.pdf"]) {
  test(`server page text equals the joined text items: ${file}`, async () => {
    const bytes = readFileSync(file);
    const pages = await pdfToPages(new Uint8Array(bytes));
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    assert.equal(pdf.numPages, pages.length);

    for (let p = 1; p <= pdf.numPages; p++) {
      const content = await (await pdf.getPage(p)).getTextContent();
      const items = content.items.filter((it): it is TextItemLike & typeof it => "str" in it);
      assert.equal(pageTextFromItems(items), pages[p - 1], `page ${p}`);

      // Pick a real sentence from the page and check the item segments spell it out.
      const sentence = pages[p - 1].replace(/\s+/g, " ").split(/(?<=\.)\s/).find((s) => s.split(" ").length >= 6);
      if (!sentence) continue;
      const ranges = locateQuote(pages, sentence)!;
      assert.ok(ranges, `page ${p}: ${sentence}`);
      const r = ranges.find((x) => x.page === p)!;
      const spelled = rangeToItems(items, r.start, r.end).map((s) => items[s.index].str.slice(s.from, s.to)).join(" ");
      assert.equal(normalize(spelled), normalize(pages[p - 1].slice(r.start, r.end)));
    }
  });
}
