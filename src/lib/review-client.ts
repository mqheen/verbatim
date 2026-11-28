import { parseNdjson, type Stage } from "./stages";
import type { DocumentReview } from "./types";

// Read the streamed answer from /api/review. `onStage` runs each time the
// server reports that a stage started. Resolves with the finished review,
// rejects with the server's message if the review failed.
export async function readReviewStream(
  res: Response,
  onStage: (stage: Stage, mock: boolean) => void,
): Promise<{ review: DocumentReview; pages: string[]; mock: boolean; documentId?: string; reviewId?: string }> {
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  if (!res.body) throw new Error("The server sent an empty response.");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const parsed = parseNdjson(done ? buffer + "\n" : buffer);
    buffer = parsed.rest;
    for (const e of parsed.events) {
      if (e.type === "stage") onStage(e.stage, Boolean(e.mock));
      else if (e.type === "error") throw new Error(e.error);
      else return { review: e.review, pages: e.pages, mock: e.mock, documentId: e.documentId, reviewId: e.reviewId };
    }
    if (done) throw new Error("The connection ended before the review finished.");
  }
}
