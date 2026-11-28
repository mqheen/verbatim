import type { CellStatus, ChecklistItem, DocumentReview, VerifiedAnswer } from "./types";

export type StatusFilter = "all" | CellStatus;

export interface StatusCounts {
  found: number;
  not_found: number;
  unsupported: number;
}

export function countStatuses(review: DocumentReview): StatusCounts {
  const c: StatusCounts = { found: 0, not_found: 0, unsupported: 0 };
  for (const a of review.answers) c[a.status]++;
  return c;
}

// e.g. "7 found · 5 not in document · 0 thrown out"
export function countsText(c: StatusCounts): string {
  return `${c.found} found · ${c.not_found} not in document · ${c.unsupported} thrown out`;
}

// The text a search may match. Verified quotes and the explanations of found
// and not-in-document answers. A thrown-out answer contributes nothing: its
// explanation and its rejected quotes are unverified claims, and search
// results must never surface them.
export function searchableText(answer: VerifiedAnswer): string {
  if (answer.status === "unsupported") return "";
  return [...answer.quotes.map((q) => q.text), answer.explanation].join("\n").toLowerCase();
}

export function matchesQuery(answer: VerifiedAnswer, query: string): boolean {
  const q = query.trim().toLowerCase().replace(/\s+/g, " ");
  if (!q) return true;
  return searchableText(answer).replace(/\s+/g, " ").includes(q);
}

export function matchesFilter(answer: VerifiedAnswer | undefined, filter: StatusFilter, query: string): boolean {
  if (!answer) return false;
  if (filter !== "all" && answer.status !== filter) return false;
  return matchesQuery(answer, query);
}

export function isFiltering(filter: StatusFilter, query: string): boolean {
  return filter !== "all" || query.trim() !== "";
}

// Questions to show: when filtering, only questions where at least one
// document has a matching answer. Otherwise all of them, in checklist order.
export function visibleItems(items: ChecklistItem[], reviews: DocumentReview[], filter: StatusFilter, query: string): ChecklistItem[] {
  if (!isFiltering(filter, query)) return items;
  return items.filter((it) =>
    reviews.some((r) =>
      matchesFilter(
        r.answers.find((a) => a.itemId === it.id),
        filter,
        query,
      ),
    ),
  );
}

// How many answers in total match, for the filter bar.
export function matchCount(reviews: DocumentReview[], filter: StatusFilter, query: string): number {
  let n = 0;
  for (const r of reviews) for (const a of r.answers) if (matchesFilter(a, filter, query)) n++;
  return n;
}
