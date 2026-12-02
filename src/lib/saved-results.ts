import type { ChecklistItem, DocumentReview } from "./types";
import raw from "./saved-results.json";

// Results from a real Claude run on each sample document, saved in the repo (made
// by scripts/make-saved-results.ts). "Try a contract" and "Try a privacy policy"
// show these instantly, labeled with the date, and "Run it live" runs the real
// pipeline again. A saved result is only used if the sample's checklist still has
// the same questions it was made with, so it can never be shown against a
// different checklist.

export interface SavedEntry {
  generatedAt?: string; // when this entry was made, if later than the file's date
  model?: string; // the model that made it, if different from the file's
  templateId: string;
  items: { id: string; question: string }[];
  review: DocumentReview;
  pages: string[];
}

export interface SavedResults {
  version: number;
  generatedAt: string; // ISO date of the run
  model: string;
  entries: Record<string, SavedEntry>;
}

export const SAVED = raw as unknown as SavedResults;

export function findSaved(data: SavedResults, file: string, items: ChecklistItem[]): SavedEntry | null {
  const e = data.entries[file];
  if (!e || e.items.length !== items.length) return null;
  return e.items.every((it, i) => it.id === items[i].id && it.question === items[i].question) ? e : null;
}

export { formatSavedDate } from "./saved-date";
