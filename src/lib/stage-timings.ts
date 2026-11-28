import type { Stage } from "./stages";

// Real elapsed time per stage of one review, measured in the browser when each
// stage event arrives. Extract includes the upload and the server reading the
// PDF. Model is the wait for the model. Check is the quote check. A stage that
// never reported has no number: nothing here is estimated.

export interface StageMark {
  stage: Stage | "done";
  t: number; // milliseconds on any monotonic clock
}

export interface StageTimings {
  extractMs: number | null;
  modelMs: number | null;
  checkMs: number | null;
  totalMs: number | null;
}

export function stageTimings(startedAt: number, marks: StageMark[]): StageTimings {
  const at = (s: StageMark["stage"]) => marks.find((m) => m.stage === s)?.t;
  const waiting = at("waiting");
  const checking = at("checking");
  const done = at("done");
  const diff = (a: number | undefined, b: number | undefined) => (a === undefined || b === undefined ? null : Math.max(0, b - a));
  return {
    extractMs: diff(startedAt, waiting),
    modelMs: diff(waiting, checking),
    checkMs: diff(checking, done),
    totalMs: diff(startedAt, done),
  };
}

export function formatMs(ms: number | null): string {
  if (ms === null) return "n/a";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(ms < 10000 ? 2 : 1)} s`;
}
