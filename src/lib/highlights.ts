import { locateQuote } from "./locate";
import type { ChecklistItem, DocumentReview } from "./types";

// Every verified quote in a document, placed on its page(s), tagged with the
// number of the question it answers. Only "found" answers contribute: a
// thrown-out answer has no verified quote, so it never gets a highlight.

export interface Highlight {
  key: string; // stable id: itemId + quote index
  itemId: string;
  number: number; // question number in the checklist, 1-based
  quoteIndex: number;
  ranges: { page: number; start: number; end: number }[]; // raw offsets, one per page the quote touches
}

export interface HighlightSet {
  placed: Highlight[];
  unplaced: { itemId: string; number: number; quoteIndex: number; text: string; page: number }[]; // verified but could not be positioned
}

export function buildHighlights(review: DocumentReview, items: ChecklistItem[], pages: string[]): HighlightSet {
  const placed: Highlight[] = [];
  const unplaced: HighlightSet["unplaced"] = [];
  items.forEach((item, i) => {
    const a = review.answers.find((x) => x.itemId === item.id);
    if (!a || a.status !== "found") return;
    a.quotes.forEach((q, quoteIndex) => {
      const ranges = locateQuote(pages, q.text);
      if (ranges) placed.push({ key: `${item.id}:${quoteIndex}`, itemId: item.id, number: i + 1, quoteIndex, ranges });
      else unplaced.push({ itemId: item.id, number: i + 1, quoteIndex, text: q.text, page: q.page });
    });
  });
  return { placed, unplaced };
}

// The highlights on one page, as raw ranges, with whether each belongs to the
// selected question.
export function highlightsOnPage(set: HighlightSet, page: number, selectedItemId: string | null) {
  return set.placed.flatMap((h) =>
    h.ranges
      .filter((r) => r.page === page)
      .map((r) => ({ key: `${h.key}:${r.page}`, itemId: h.itemId, number: h.number, start: r.start, end: r.end, active: h.itemId === selectedItemId })),
  );
}

// Pages that have at least one highlight, with how many questions they answer.
export function highlightCountByPage(set: HighlightSet): Map<number, number> {
  const perPage = new Map<number, Set<string>>();
  for (const h of set.placed) for (const r of h.ranges) perPage.set(r.page, (perPage.get(r.page) ?? new Set()).add(h.itemId));
  return new Map([...perPage].map(([p, s]) => [p, s.size]));
}
