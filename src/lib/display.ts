import type { CellStatus, ChecklistItem, DocumentReview, VerifiedAnswer } from "./types";

// Display helpers for the results table and CSV export. Pure functions, so
// they can be tested without rendering the UI.

export const STATUS_LABELS: Record<CellStatus, string> = {
  found: "Found",
  not_found: "Not in document",
  unsupported: "Thrown out",
};

// Collapse every run of whitespace, including line breaks from the PDF, into
// one space. Display only: quote checking still uses verify.ts.
export function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

// The text for one answer in the CSV export.
export function csvCellValue(answer: VerifiedAnswer | undefined): string {
  if (!answer) return "";
  if (answer.status !== "found") return STATUS_LABELS[answer.status];
  return answer.quotes.map((q) => `p.${q.page}: "${oneLine(q.text)}"`).join(" | ");
}

export function toCsv(rows: string[][]): string {
  return rows.map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
}

export function buildCsv(items: ChecklistItem[], results: [name: string, review: DocumentReview | null][]): string {
  const header = ["document", ...items.map((i) => i.question)];
  const rows = results.map(([name, review]) => [
    name,
    ...items.map((it) => (review ? csvCellValue(review.answers.find((a) => a.itemId === it.id)) : "")),
  ]);
  return toCsv([header, ...rows]);
}

// True when the model found nothing at all in a document, which usually means
// the checklist is meant for a different kind of document.
export function nothingInDocument(review: DocumentReview): boolean {
  return review.answers.length > 0 && review.answers.every((a) => a.status === "not_found");
}

// Whether the model's explanation may be shown. An "unsupported" answer was
// thrown out, so its explanation is an unverified claim and is never shown.
export function showExplanation(answer: VerifiedAnswer): boolean {
  return answer.status !== "unsupported" && oneLine(answer.explanation).length > 0;
}

// Why the quote check rejected a quote, in words. These are the reasons
// DocumentIndex.check() reports; nothing is guessed.
export function checkReason(reason: "too_short" | "has_ellipsis" | "not_in_document"): string {
  if (reason === "too_short") return "Too short to count as a quote, so it was not searched for.";
  if (reason === "has_ellipsis") return "Contains an ellipsis, so it was not searched for.";
  return "Searched every page. This text is not in the document.";
}

// A quote formatted for pasting into a note or a memo:
//   Services Agreement.pdf, p. 2: "Neither party may assign..."
export function citation(fileName: string, page: number, quote: string): string {
  return `${fileName}, p. ${page}: "${oneLine(quote)}"`;
}
