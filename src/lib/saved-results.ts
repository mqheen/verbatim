import type { ChecklistItem, DocumentReview } from "./types";
import raw from "./saved-results.json";

// Results from a real Claude run on each sample document, saved in the repo (made
// by scripts/make-saved-results.ts). "Try a contract" and "Try a privacy policy"
// show these instantly, labeled with the date, and "Run it live" runs the real
// pipeline again. A saved result is only used if the sample's checklist still has
// the same questions it was made with, so it can never be shown against a
// different checklist.

export interface SavedEntry {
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

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "2026-11-28T22:05:19.304Z" becomes "28 Nov 2026" (the UTC date, so it reads the same everywhere).
export function formatSavedDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}
