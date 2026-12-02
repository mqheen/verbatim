import { collapseForDisplay } from "./excerpt";
import { locateQuote } from "./locate";
import { buildReadout } from "./readout";
import { formatSavedDate } from "./saved-date";
import type { SavedResults } from "./saved-results";
import { creditFor, type SampleCredit } from "./samples";

// What the home page's preview shows: one real answer from a saved review, with the page it was
// found on. Nothing in it is written for the page. The question, the model's quote, the page text,
// the highlight (placed by the same code the app uses to place a highlight) and the match details
// all come from the saved review. It is built on the server, so the page does not load the saved
// reviews (which are large) into the browser.

export interface HomePreview {
  file: string; // the sample the answer comes from, so a click can open the whole review
  number: number; // the question's place in the checklist
  total: number;
  question: string;
  quote: string; // the model's quote, which the check found in the document
  page: number;
  excerpt: string; // a stretch of the page around the quote, tidied for display
  ranges: [number, number][]; // where the quote sits inside the excerpt
  readout: string; // the one-line match details, for example "Exact match · 14 words · p.12 · lines 3-4"
  savedDate: string; // when the real run was made, as shown elsewhere in the app
  model: string;
  credit: SampleCredit | null; // set when the document is a real, openly licensed one
}

const AROUND = 220; // characters of the page to show on each side of the quote

export function buildHomePreview(saved: SavedResults, file: string, itemId: string): HomePreview | null {
  const entry = saved.entries[file];
  if (!entry) return null;
  const answer = entry.review.answers.find((a) => a.itemId === itemId);
  const quote = answer?.status === "found" ? answer.quotes[0] : undefined;
  if (!answer || !quote) return null;

  // The same placement the viewer uses. If it cannot place the quote, there is no honest highlight to show.
  const placed = locateQuote(entry.pages, quote.text)?.filter((r) => r.page === quote.page);
  if (!placed || placed.length === 0) return null;
  const pageText = entry.pages[quote.page - 1] ?? "";
  const from = pageText.lastIndexOf("\n", Math.max(0, placed[0].start - AROUND)) + 1;
  // End on a word boundary, so the excerpt never stops in the middle of a word.
  const rawTo = Math.min(pageText.length, placed[placed.length - 1].end + AROUND);
  const gap = pageText.slice(rawTo).search(/\s/);
  const to = gap === -1 ? pageText.length : rawTo + gap;
  const tidy = collapseForDisplay(
    pageText.slice(from, to),
    placed.map((r) => [r.start - from, r.end - from] as [number, number]),
  );
  if (tidy.ranges.length === 0) return null;

  const number = entry.items.findIndex((i) => i.id === itemId) + 1;
  return {
    file,
    number,
    total: entry.items.length,
    question: entry.items[number - 1]?.question ?? "",
    quote: quote.text,
    page: quote.page,
    excerpt: tidy.text,
    ranges: tidy.ranges,
    readout: buildReadout(entry.pages, quote.text, quote.page).text,
    savedDate: formatSavedDate(entry.generatedAt ?? saved.generatedAt),
    model: entry.model ?? saved.model,
    credit: creditFor(file),
  };
}
