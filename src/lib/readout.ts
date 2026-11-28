import { locateQuote } from "./locate";
import { normalize } from "./verify";

// A short, factual readout of what the quote check did for one verified quote.
// Display only. verify.ts decides whether a quote counts; this describes the
// match it found, using the same position mapping the PDF highlights use.
//
// Only facts the code knows are reported:
//   - the quote was found as an exact match of the normalized text (always true
//     for a verified quote, since that is what verify.ts requires)
//   - how many words it has, which page(s) it is on
//   - which extracted lines it covers (the page text breaks lines where the PDF
//     does, so these are lines of the extracted text)
//   - which formatting differences normalization had to ignore, found by looking
//     at the raw text the quote matched

export interface Readout {
  words: number;
  pages: [number, number]; // first and last page of the match
  lines: [number, number] | null; // extracted-text lines, only when the match is on one page
  normalized: string[]; // formatting differences that were ignored, in a fixed order
  located: boolean; // false if the raw position could not be mapped (the quote is still verified)
  text: string; // the one-line version
}

const lineAt = (page: string, offset: number) => 1 + (page.slice(0, offset).match(/\n/g)?.length ?? 0);

// The formatting differences present in the raw span the quote matched.
export function normalizationNotes(raw: string, quote: string): string[] {
  const notes: string[] = [];
  const hyphenBreak = /(\p{L})-[^\S\n]*\n\s*(\p{L})/u;
  if (/[\u2018\u2019\u201a\u201b\u2032]/.test(raw)) notes.push("curly apostrophe");
  if (/[\u201c\u201d\u201e\u201f\u2033]/.test(raw)) notes.push("curly quotes");
  if (/[\u2010-\u2015\u2212]/.test(raw)) notes.push("dash style");
  if (hyphenBreak.test(raw)) notes.push("hyphenated line break");
  if (/\n/.test(raw.replace(new RegExp(hyphenBreak.source, "gu"), "$1$2"))) notes.push("line break");
  if (/[ \t]{2,}|[\u00a0\u2000-\u200a\u202f\u205f\u3000]/.test(raw)) notes.push("extra spaces");
  if (/[\u00ad\u200b-\u200d\ufeff]/.test(raw)) notes.push("invisible characters");
  const plain = raw.replace(/[\u2018\u2019\u201a\u201b\u2032\u201c\u201d\u201e\u201f\u2033\u2010-\u2015\u2212\u00ad\u200b-\u200d\ufeff\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, "");
  if (plain.normalize("NFKC") !== plain) notes.push("ligature");
  const letters = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, "");
  const a = letters(raw);
  const b = letters(quote);
  if (a !== b && a.toLowerCase() === b.toLowerCase()) notes.push("capitalization");
  return notes;
}

export function buildReadout(pages: string[], quote: string, page: number): Readout {
  const words = normalize(quote).split(" ").filter(Boolean).length;
  const ranges = locateQuote(pages, quote);
  let first = page;
  let last = page;
  let lines: Readout["lines"] = null;
  let normalized: string[] = [];
  if (ranges && ranges.length) {
    first = ranges[0].page;
    last = ranges[ranges.length - 1].page;
    if (first === last) {
      const raw = pages[first - 1] ?? "";
      const r = ranges[0];
      lines = [lineAt(raw, r.start), lineAt(raw, Math.max(r.start, r.end - 1))];
    }
    const rawSpan = ranges.map((r) => (pages[r.page - 1] ?? "").slice(r.start, r.end)).join("\n");
    normalized = normalizationNotes(rawSpan, quote);
  }
  const where = first === last ? `p.${first}` : `pp.${first}-${last}`;
  const parts = ["Exact match", `${words} word${words === 1 ? "" : "s"}`, where];
  if (lines) parts.push(lines[0] === lines[1] ? `line ${lines[0]}` : `lines ${lines[0]}-${lines[1]}`);
  if (normalized.length) parts.push(`normalized: ${normalized.join(", ")}`);
  return { words, pages: [first, last], lines, normalized, located: Boolean(ranges), text: parts.join(" · ") };
}
