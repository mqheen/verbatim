import type { Checklist, DocumentReview } from "./types";
import type { StageTimings } from "./stage-timings";

// What is kept of the last run, so a reload does not lose it. Stored in this
// browser only (IndexedDB), never sent anywhere. This file holds the pure parts:
// what to keep, and checking what comes back. The database calls live in idb.ts.

export const SESSION_VERSION = 1;
export const PDF_BYTE_BUDGET = 12 * 1024 * 1024; // keep the PDFs only if they fit comfortably

export interface SavedResult {
  review: DocumentReview;
  pages: string[];
  timings: StageTimings;
  saved?: { date: string; model: string }; // set when these are the saved results of a real run on a sample
}

export interface SavedSession {
  v: number;
  savedAt: number;
  checklist: Checklist;
  results: Record<string, SavedResult>;
  files: Record<string, Blob>; // empty when the PDFs were too big to keep
}

// Which files to keep: all of them if together they fit the budget, else none,
// so the saved session is never half-viewable.
export function filesToKeep<T extends { size: number }>(files: Record<string, T>, budget = PDF_BYTE_BUDGET): Record<string, T> {
  const total = Object.values(files).reduce((n, f) => n + f.size, 0);
  return total <= budget ? files : {};
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

// Accept a stored record only if it has the shape the app needs. Anything else
// reads as "no saved session" instead of crashing the page.
export function parseSession(raw: unknown): SavedSession | null {
  if (!isObj(raw) || raw.v !== SESSION_VERSION || typeof raw.savedAt !== "number") return null;
  const checklist = raw.checklist;
  if (!isObj(checklist) || typeof checklist.id !== "string" || typeof checklist.name !== "string" || !Array.isArray(checklist.items)) return null;
  if (!checklist.items.every((i) => isObj(i) && typeof i.id === "string" && typeof i.question === "string")) return null;
  if (!isObj(raw.results)) return null;
  const results: Record<string, SavedResult> = {};
  for (const [name, r] of Object.entries(raw.results)) {
    if (!isObj(r) || !isObj(r.review) || !Array.isArray(r.review.answers) || !Array.isArray(r.pages) || !r.pages.every((p) => typeof p === "string")) return null;
    if (!isObj(r.timings)) return null;
    results[name] = r as unknown as SavedResult;
  }
  if (Object.keys(results).length === 0) return null;
  const files: Record<string, Blob> = {};
  if (isObj(raw.files)) for (const [name, f] of Object.entries(raw.files)) if (typeof Blob !== "undefined" && f instanceof Blob) files[name] = f;
  return { v: SESSION_VERSION, savedAt: raw.savedAt, checklist: checklist as unknown as Checklist, results, files };
}
