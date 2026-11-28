import { buildReadout, type Readout } from "./readout";
import type { Checklist, ChecklistItem, DocumentReview, Usage, VerifiedAnswer } from "./types";

// The shapes between the app's results and the database rows. Pure, so the mapping can be
// tested without a database. Answers are only ever written by server code, after verify.ts
// has run, so a stored "found" answer has quotes the code found in the document.

export const pdfPath = (userId: string, reviewId: string, documentId: string) => `${userId}/${reviewId}/${documentId}.pdf`;

export interface AnswerRow {
  document_id: string;
  user_id: string;
  item_id: string;
  status: VerifiedAnswer["status"];
  quotes: VerifiedAnswer["quotes"];
  dropped_quotes: string[];
  explanation: string;
  readout: Readout[];
}

// One row per answer. The readout is worked out here, from the page text, so a shared page can
// show it without ever holding the document's text. A thrown-out answer's explanation is an
// unverified claim that is never shown, so it is not stored at all.
export function answerRow(userId: string, documentId: string, a: VerifiedAnswer, pages: string[]): AnswerRow {
  return {
    document_id: documentId,
    user_id: userId,
    item_id: a.itemId,
    status: a.status,
    quotes: a.quotes,
    dropped_quotes: a.droppedQuotes,
    explanation: a.status === "unsupported" ? "" : a.explanation,
    readout: a.quotes.map((q) => buildReadout(pages, q.text, q.page)),
  };
}

export function rowToAnswer(r: { item_id: string; status: VerifiedAnswer["status"]; quotes: VerifiedAnswer["quotes"]; dropped_quotes: string[]; explanation: string }): VerifiedAnswer {
  return { itemId: r.item_id, status: r.status, quotes: r.quotes ?? [], droppedQuotes: r.dropped_quotes ?? [], explanation: r.explanation ?? "" };
}

// A saved document back into the review the page already knows how to show. Usage is what was
// recorded for it (zeros if nothing was).
export function documentToReview(doc: { file_name: string; page_count: number }, answers: Parameters<typeof rowToAnswer>[0][], usage?: Partial<Usage>): DocumentReview {
  return {
    documentName: doc.file_name,
    pageCount: doc.page_count,
    answers: answers.map(rowToAnswer),
    usage: { model: usage?.model ?? "", inputTokens: usage?.inputTokens ?? 0, outputTokens: usage?.outputTokens ?? 0, costUsd: usage?.costUsd ?? null, latencyMs: usage?.latencyMs ?? 0 },
  };
}

// The review's checklist snapshot plus any new questions (asked later), without repeats.
export function mergeChecklistItems(snapshot: Checklist, items: ChecklistItem[]): Checklist {
  const have = new Set(snapshot.items.map((i) => i.id));
  return { ...snapshot, items: [...snapshot.items, ...items.filter((i) => !have.has(i.id))] };
}

export function counts(answers: { status: string }[]) {
  const c = { found: 0, not_found: 0, unsupported: 0 };
  for (const a of answers) if (a.status in c) c[a.status as keyof typeof c]++;
  return c;
}

// The review's status from its documents: all done, some failed, or none worked.
export function reviewStatus(docStatuses: ("done" | "error")[]): "done" | "partial" | "error" | "running" {
  if (docStatuses.length === 0) return "running";
  const ok = docStatuses.filter((s) => s === "done").length;
  return ok === docStatuses.length ? "done" : ok === 0 ? "error" : "partial";
}

// A title for a new review from the files in it: "lease.pdf", or "lease.pdf and 2 more".
export function defaultTitle(fileNames: string[]): string {
  const names = fileNames.map((n) => n.replace(/\s+/g, " ").trim()).filter(Boolean);
  const t = names.length === 0 ? "Review" : names.length === 1 ? names[0] : `${names[0]} and ${names.length - 1} more`;
  return t.slice(0, 200);
}

export function cleanTitle(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const t = raw.replace(/\s+/g, " ").trim();
  return t.length >= 1 && t.length <= 200 ? t : null;
}
