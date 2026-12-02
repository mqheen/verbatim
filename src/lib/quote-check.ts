import { checkReason } from "./display";
import { locateQuote } from "./locate";
import { buildReadout } from "./readout";
import type { SavedResults } from "./saved-results";
import { DocumentIndex } from "./verify";

// The home page's quote check: type a quote, and the same code the app uses on every answer decides
// whether it is in the sample paper. This file only arranges what that code says. The verdict is
// DocumentIndex.check (verify.ts), the match details are buildReadout, and the highlight is placed by
// locateQuote, the same code the viewer uses. Nothing is staged, and the preset quotes are taken from
// the saved review of the paper, not written for the page.

export interface Excerpt {
  text: string; // a few lines of the page, as the PDF breaks them
  ranges: [number, number][]; // where the quote sits inside text
}

/**
 * Two or three lines of the page around a match: the lines the match is on, with a line of context
 * before it (and after, if there is room) up to maxLines. A match longer than maxLines shows its first
 * maxLines lines. Blank lines are skipped. start and end are raw offsets into the page text.
 */
export function excerptLines(page: string, start: number, end: number, maxLines = 3): Excerpt {
  const lines: { text: string; from: number; to: number }[] = [];
  let at = 0;
  for (const raw of page.split("\n")) {
    if (raw.trim()) lines.push({ text: raw, from: at, to: at + raw.length });
    at += raw.length + 1;
  }
  const hit = lines.flatMap((l, i) => (l.to > start && l.from < end ? [i] : []));
  if (hit.length === 0) return { text: "", ranges: [] };
  const lo0 = hit[0];
  let lo = lo0;
  let hi = Math.min(hit[hit.length - 1], lo0 + maxLines - 1);
  while (hi - lo + 1 < maxLines && (lo > 0 || hi < lines.length - 1)) {
    if (lo > 0) lo--;
    if (hi - lo + 1 < maxLines && hi < lines.length - 1) hi++;
  }
  const ranges: [number, number][] = [];
  let joined = 0;
  const parts: string[] = [];
  for (let i = lo; i <= hi; i++) {
    const l = lines[i];
    const a = Math.max(start, l.from);
    const b = Math.min(end, l.to);
    if (b > a) ranges.push([joined + (a - l.from), joined + (b - l.from)]);
    parts.push(l.text);
    joined += l.text.length + 1;
  }
  return { text: parts.join("\n"), ranges };
}

export type QuoteVerdict =
  | { ok: true; page: number; readout: string; excerpt: Excerpt | null }
  | { ok: false; reason: string };

/** The verdict for a typed quote, or null when there is nothing to check. */
export function checkQuote(pages: string[], index: DocumentIndex, quote: string): QuoteVerdict | null {
  if (!quote.trim()) return null;
  const verdict = index.check(quote);
  if (!verdict.ok) return { ok: false, reason: checkReason(verdict.reason) };
  const placed = locateQuote(pages, quote)?.find((r) => r.page === verdict.page) ?? null;
  return {
    ok: true,
    page: verdict.page,
    readout: buildReadout(pages, quote, verdict.page).text,
    excerpt: placed ? excerptLines(pages[verdict.page - 1] ?? "", placed.start, placed.end) : null,
  };
}

export interface QuotePreset {
  label: string;
  quote: string;
}

export interface QuoteCheckSetup {
  file: string; // the sample the text comes from
  presets: QuotePreset[]; // the first is a real quote from the saved review
  initial: QuoteVerdict; // the verdict for the first preset, so the page can show it before anything loads
}

// The first number in the quote, changed to a different one, as long as the check really does reject the
// result. Tries each number in turn. Null if no change makes it fail.
export function changeANumber(quote: string, index: DocumentIndex): string | null {
  for (const m of quote.matchAll(/\d+(?:[.,]\d+)*/g)) {
    const next = String((Number(m[0][0]) % 9) + 1); // always a different digit
    const alt = quote.slice(0, m.index) + next + m[0].slice(1) + quote.slice(m.index + m[0].length);
    if (!index.check(alt).ok) return alt;
  }
  return null;
}

/**
 * The quote check's setup, from one saved, verified answer. "A real quote" is that answer's first quote.
 * The other presets are made from it: one number changed (the check rejects it), some words in capitals
 * (capitals are ignored, so it still verifies) and its first two words (too short to count). Null if the
 * saved review cannot supply all four.
 */
export function buildQuoteCheck(saved: SavedResults, file: string, itemId: string): QuoteCheckSetup | null {
  const entry = saved.entries[file];
  const answer = entry?.review.answers.find((a) => a.itemId === itemId);
  const quote = answer?.status === "found" ? answer.quotes[0]?.text : undefined;
  if (!entry || !quote) return null;
  const index = new DocumentIndex(entry.pages);
  const changed = changeANumber(quote, index);
  const words = quote.split(" ");
  const capitals = words.map((w, i) => (i < 4 ? w.toUpperCase() : w)).join(" ");
  const short = words.slice(0, 2).join(" ");
  const initial = checkQuote(entry.pages, index, quote);
  if (!changed || !initial?.ok || !index.check(capitals).ok || index.check(short).ok) return null;
  return {
    file,
    presets: [
      { label: "A real quote", quote },
      { label: "One number changed", quote: changed },
      { label: "Different capitals", quote: capitals },
      { label: "Too short", quote: short },
    ],
    initial,
  };
}
