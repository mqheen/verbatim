// Which documents to start next. At most MAX_CONCURRENT reviews run at once, so
// a big batch doesn't open dozens of requests, and one failure never stops
// the others: a finished, failed or cancelled document just frees its slot.

export type JobState = "waiting" | "running" | "done" | "error" | "cancelled";

export const MAX_CONCURRENT = 2;

// Indexes of the waiting jobs to start now, in order.
export function startable(states: JobState[], limit = MAX_CONCURRENT): number[] {
  const room = Math.max(0, limit - states.filter((s) => s === "running").length);
  const out: number[] = [];
  states.forEach((s, i) => {
    if (s === "waiting" && out.length < room) out.push(i);
  });
  return out;
}

export function isBusy(states: JobState[]): boolean {
  return states.some((s) => s === "waiting" || s === "running");
}
