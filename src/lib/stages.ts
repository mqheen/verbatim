import type { DocumentReview } from "./types";

// The real stages of one review, as the server reports them. The page only
// moves to a stage when the matching event arrives. There are no timers and
// no percentages: a stage is either happening, finished, or not started.

export type Stage = "extracting" | "waiting" | "checking";

export type ReviewEvent =
  | { type: "stage"; stage: Stage; mock?: boolean }
  | { type: "done"; review: DocumentReview; pages: string[]; mock: boolean; documentId?: string; reviewId?: string } // documentId: the saved copy, for signed-in reviews
  | { type: "error"; error: string };

const ORDER: Stage[] = ["extracting", "waiting", "checking"];

export interface StageStep {
  stage: Stage | "done";
  label: string;
  status: "complete" | "active" | "pending";
}

// The four steps to show, with the state of each. `current` is the last stage
// the server reported, or "done" once the review arrived.
export function stageSteps(current: Stage | "done", mock: boolean): StageStep[] {
  const labels: Record<Stage | "done", string> = {
    extracting: "Extracting text",
    waiting: mock ? "Waiting for the mock model" : "Waiting for Claude",
    checking: "Checking quotes",
    done: "Done",
  };
  const at = current === "done" ? ORDER.length : ORDER.indexOf(current);
  return [...ORDER, "done" as const].map((stage, i) => ({
    stage,
    label: labels[stage],
    status: current === "done" || i < at ? "complete" : i === at ? "active" : "pending",
  }));
}

// Split a streamed response into events. The server sends one JSON object per
// line. Whatever follows the last newline is a partial line, returned as `rest`
// so the caller can prepend it to the next chunk.
export function parseNdjson(buffer: string): { events: ReviewEvent[]; rest: string } {
  const lines = buffer.split("\n");
  const rest = lines.pop() ?? "";
  const events: ReviewEvent[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      throw new Error("The server sent a response this page could not read.");
    }
    const type = (value as { type?: unknown } | null)?.type;
    if (type !== "stage" && type !== "done" && type !== "error") throw new Error("The server sent an unexpected response.");
    events.push(value as ReviewEvent);
  }
  return { events, rest };
}

export function encodeEvent(event: ReviewEvent): string {
  return JSON.stringify(event) + "\n";
}
