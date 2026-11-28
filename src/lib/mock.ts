import type { ModelClient, ModelResult } from "./model";
import type { Checklist, DocumentText, ModelAnswer } from "./types";

// A fake model for trying the interface without an API key (VERBATIM_MOCK=1).
// It is NOT a real reviewer: it picks a sentence that shares words with each
// question. It also returns one invented quote on purpose, so you can see the
// verifier reject it. Never use mock results as evaluation numbers.

const STOP = new Set(
  "the a an and or of to in on for is are be by with what does do can how when who which there any this that from at it its your their".split(" "),
);

function words(s: string): string[] {
  return s.toLowerCase().match(/[a-z]{4,}/g)?.filter((w) => !STOP.has(w)) ?? [];
}

export class MockClient implements ModelClient {
  readonly model = "mock";

  async review(doc: DocumentText, checklist: Checklist, signal?: AbortSignal): Promise<ModelResult> {
    // Mock-only test hooks, so the stages are visible and failures can be tried
    // without an API: a delay (VERBATIM_MOCK_DELAY_MS), and a simulated failure
    // for any file whose name contains "fail".
    const delay = Number(process.env.VERBATIM_MOCK_DELAY_MS) || 0;
    if (delay > 0) {
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(resolve, delay);
        signal?.addEventListener("abort", () => {
          clearTimeout(t);
          reject(new Error("Cancelled."));
        });
      });
    }
    if (/fail/i.test(doc.name)) throw new Error("Simulated failure (mock mode only).");
    const sentences = doc.pages
      .join("\n")
      .replace(/\s+/g, " ")
      .split(/(?<=[.!?])\s+/)
      .filter((s) => s.split(" ").length >= 6);

    const answers: ModelAnswer[] = checklist.items.map((item, i) => {
      const keys = words(item.question);
      let best = "";
      let bestScore = 1;
      for (const s of sentences) {
        const sw = new Set(words(s));
        const score = keys.filter((k) => sw.has(k)).length;
        if (score > bestScore) {
          best = s;
          bestScore = score;
        }
      }
      if (i === 1) {
        return { item_id: item.id, status: "found", quotes: ["This sentence was invented by the mock model and is not in the document."], explanation: "(mock) invented answer" };
      }
      return best
        ? { item_id: item.id, status: "found", quotes: [best], explanation: "(mock) closest matching sentence" }
        : { item_id: item.id, status: "not_found", quotes: [], explanation: "(mock) no matching sentence" };
    });

    return { answers, inputTokens: 0, outputTokens: 0 };
  }
}
