import { locateQuote } from "./locate";
import type { ChecklistItem, DocumentReview } from "./types";
import { DocumentIndex, type QuoteCheck } from "./verify";

// The quote-check replay, built from a real DocumentReview. Nothing here is
// scripted: every step is a quote the model gave, and its outcome is what the
// code decided. A kept quote is placed where `locateQuote` finds the match that
// verify.ts found. A thrown-out quote gets its reason by asking
// `DocumentIndex.check()` again, which is deterministic, so it gives the same
// answer the review did.
//
// Limitation: a review stores verified quotes and dropped quotes separately,
// not in the order the model wrote them, so each answer lists its verified
// quotes first and its dropped quotes after.

export type RejectReason = Extract<QuoteCheck, { ok: false }>["reason"];

export interface ReplayStep {
  itemId: string;
  number: number; // question number in the checklist, 1-based
  question: string;
  quote: string;
  outcome:
    | { kind: "kept"; page: number; line: number; start: number; end: number } // line is 0-based within the page text, start and end are offsets inside that line
    | { kind: "thrown"; reason: RejectReason };
}

export function buildReplay(review: DocumentReview, items: ChecklistItem[], pages: string[]): ReplayStep[] {
  const index = new DocumentIndex(pages);
  const steps: ReplayStep[] = [];
  items.forEach((item, i) => {
    const a = review.answers.find((x) => x.itemId === item.id);
    if (!a) return;
    const base = { itemId: item.id, number: i + 1, question: item.question };
    for (const q of a.quotes) {
      const where = locateQuote(pages, q.text)?.[0];
      if (!where) continue; // verified but not placeable: left out rather than guessed
      const text = pages[where.page - 1] ?? "";
      const line = text.slice(0, where.start).split("\n").length - 1;
      const lineStart = text.lastIndexOf("\n", where.start - 1) + 1;
      const lineEnd = text.indexOf("\n", where.start);
      const end = Math.min(where.end, lineEnd === -1 ? text.length : lineEnd);
      steps.push({ ...base, quote: q.text, outcome: { kind: "kept", page: where.page, line, start: where.start - lineStart, end: end - lineStart } });
    }
    for (const q of a.droppedQuotes) {
      const check = index.check(q);
      // check() only fails for dropped quotes. If it somehow passes, the review
      // and this check disagree, so show nothing instead of a wrong cross.
      if (!check.ok) steps.push({ ...base, quote: q, outcome: { kind: "thrown", reason: check.reason } });
    }
  });
  return steps;
}

export function rejectText(reason: RejectReason): string {
  switch (reason) {
    case "not_in_document":
      return "Not in document.";
    case "too_short":
      return "Too short to check. Quotes need at least 4 words.";
    case "has_ellipsis":
      return "Uses an ellipsis, so it is not one continuous passage.";
  }
}

// One thing the replay does, in order.
export type ReplayFrame =
  | { kind: "quote"; step: number } // read out the quote the model gave
  | { kind: "page"; step: number; page: number; purpose: "travel" | "search" }
  | { kind: "verdict"; step: number };

// The frames for a whole replay. A kept quote: the crawler walks page by page
// from where it is to the page the code found the quote on. A quote that is
// not in the document: it searches every page. A quote rejected before any
// search (too short, ellipsis): no searching, because the code didn't search.
export function replayFrames(steps: ReplayStep[], pageCount: number): ReplayFrame[] {
  const frames: ReplayFrame[] = [];
  let at = 1;
  steps.forEach((s, step) => {
    frames.push({ kind: "quote", step });
    if (s.outcome.kind === "kept") {
      const to = s.outcome.page;
      if (to === at) frames.push({ kind: "page", step, page: to, purpose: "travel" });
      else {
        const dir = to > at ? 1 : -1;
        for (let p = at + dir; dir === 1 ? p <= to : p >= to; p += dir) frames.push({ kind: "page", step, page: p, purpose: "travel" });
      }
      at = to;
    } else if (s.outcome.reason === "not_in_document") {
      for (let p = 1; p <= pageCount; p++) frames.push({ kind: "page", step, page: p, purpose: "search" });
      at = pageCount;
    }
    frames.push({ kind: "verdict", step });
  });
  return frames;
}

export function replaySummary(steps: ReplayStep[]) {
  const kept = steps.filter((s) => s.outcome.kind === "kept").length;
  return { kept, thrown: steps.length - kept };
}
