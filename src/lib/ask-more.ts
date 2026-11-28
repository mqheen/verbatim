import type { ChecklistItem, DocumentReview, Usage } from "./types";

// "Ask one more question": run only the questions a document has no answer for,
// then merge the new answers into the review it already has. The model call is
// the same as for a full review, just with a shorter checklist, and every new
// quote goes through the same quote check on the server.

// The checklist items this review has no answer for yet.
export function pendingItems(items: ChecklistItem[], review: DocumentReview): ChecklistItem[] {
  const have = new Set(review.answers.map((a) => a.itemId));
  return items.filter((it) => !have.has(it.id));
}

function addUsage(a: Usage, b: Usage): Usage {
  return {
    model: a.model,
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    costUsd: a.costUsd === null || b.costUsd === null ? null : a.costUsd + b.costUsd,
    latencyMs: a.latencyMs + b.latencyMs,
  };
}

// The existing review plus the new answers. A new answer replaces an old one for the
// same question. Tokens, cost and time add up, so the totals stay true to what was spent.
export function mergeReview(base: DocumentReview, extra: DocumentReview): DocumentReview {
  const fresh = new Map(extra.answers.map((a) => [a.itemId, a]));
  const kept = base.answers.filter((a) => !fresh.has(a.itemId));
  return { ...base, answers: [...kept, ...extra.answers], usage: addUsage(base.usage, extra.usage) };
}
