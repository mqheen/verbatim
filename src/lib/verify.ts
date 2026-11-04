// Quote verification: the core accuracy rule of the app.
// A quote only counts if it actually appears in the document text.
//
// PDF text extraction is messy (curly quotes, line-break hyphens, odd spacing),
// so both the document and the quote are normalized the same way before
// comparing. Normalizing never changes words, only formatting.

const MIN_QUOTE_WORDS = 4; // shorter quotes like "the Company" match too easily

export function normalize(text: string): string {
  return (
    text
      .normalize("NFKC")
      // soft hyphens and zero-width characters
      .replace(/[­​-‍﻿]/g, "")
      // a word split across lines: "termi-\nnation" -> "termination"
      .replace(/(\p{L})-\s*\n\s*(\p{L})/gu, "$1$2")
      // curly quotes and apostrophes -> straight
      .replace(/[‘’‚‛′]/g, "'")
      .replace(/[“”„‟″]/g, '"')
      // all dash variants -> "-"
      .replace(/[‐-―−]/g, "-")
      // drop hyphens inside words, so "non-compete" and a line-broken
      // "noncompete" compare equal (applied to both sides)
      .replace(/(\p{L})-(?=\p{L})/gu, "$1")
      // all whitespace runs -> one space
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase()
  );
}

export type QuoteCheck =
  | { ok: true; page: number }
  | { ok: false; reason: "too_short" | "has_ellipsis" | "not_in_document" };

// Builds a normalized copy of the whole document once, remembering where each
// page starts, so a quote that crosses a page break can still be found.
export class DocumentIndex {
  private text: string;
  private pageStarts: number[] = [];

  constructor(pages: string[]) {
    let text = "";
    for (const page of pages) {
      this.pageStarts.push(text.length);
      const n = normalize(page);
      text += n + " ";
    }
    this.text = text;
  }

  check(quote: string): QuoteCheck {
    const q = normalize(quote);
    if (/\.\.\.|…/.test(quote)) return { ok: false, reason: "has_ellipsis" };
    if (q.split(" ").filter(Boolean).length < MIN_QUOTE_WORDS) return { ok: false, reason: "too_short" };

    const at = this.text.indexOf(q);
    if (at === -1) return { ok: false, reason: "not_in_document" };
    return { ok: true, page: this.pageAt(at) };
  }

  private pageAt(offset: number): number {
    let page = 0;
    for (let i = 0; i < this.pageStarts.length; i++) {
      if (this.pageStarts[i] <= offset) page = i;
      else break;
    }
    return page + 1;
  }
}
