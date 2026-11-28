import type { ModelClient } from "./model";
import { costUsd } from "./pricing";
import type { Checklist, DocumentReview, DocumentText, VerifiedAnswer } from "./types";
import { DocumentIndex } from "./verify";

export const MAX_DOCUMENT_CHARS = 1_500_000; // about 600k tokens, well under the 1M context window

// Review one document: ask the model, then check every quote it gave.
export async function reviewDocument(
  doc: DocumentText,
  checklist: Checklist,
  client: ModelClient,
  opts: { onStage?: (stage: "waiting" | "checking") => void; signal?: AbortSignal } = {},
): Promise<DocumentReview> {
  const chars = doc.pages.reduce((n, p) => n + p.trim().length, 0);
  if (chars === 0) {
    throw new Error(`"${doc.name}" has no extractable text. It may be a scanned image.`);
  }
  if (chars > MAX_DOCUMENT_CHARS) {
    throw new Error(`"${doc.name}" is too long (${chars.toLocaleString()} characters).`);
  }

  const started = Date.now();
  opts.onStage?.("waiting"); // the model is being called now
  const result = await client.review(doc, checklist, opts.signal);
  const latencyMs = Date.now() - started;
  opts.onStage?.("checking"); // the model answered, quotes are checked next

  return {
    documentName: doc.name,
    pageCount: doc.pages.length,
    answers: verifyAnswers(doc, checklist, result.answers),
    usage: {
      model: client.model,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      costUsd: costUsd(client.model, result.inputTokens, result.outputTokens),
      latencyMs,
    },
  };
}

export function verifyAnswers(
  doc: DocumentText,
  checklist: Checklist,
  modelAnswers: { item_id: string; status: "found" | "not_found"; quotes: string[]; explanation: string }[],
): VerifiedAnswer[] {
  const index = new DocumentIndex(doc.pages);
  const byId = new Map(modelAnswers.map((a) => [a.item_id, a]));

  // One answer per checklist item, in checklist order. Items the model skipped
  // are treated as not found, and answers for unknown ids are ignored.
  return checklist.items.map((item) => {
    const a = byId.get(item.id);
    if (!a || a.status === "not_found") {
      return { itemId: item.id, status: "not_found", quotes: [], droppedQuotes: [], explanation: a?.explanation ?? "" };
    }

    const quotes: VerifiedAnswer["quotes"] = [];
    const droppedQuotes: string[] = [];
    for (const q of a.quotes) {
      const check = index.check(q);
      if (check.ok) quotes.push({ text: q, page: check.page });
      else droppedQuotes.push(q);
    }

    return {
      itemId: item.id,
      // The rule: no verified quote, no answer.
      status: quotes.length > 0 ? "found" : "unsupported",
      quotes,
      droppedQuotes,
      explanation: a.explanation,
    };
  });
}
