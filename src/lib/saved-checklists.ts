import { parseSaved } from "./checklist-io";
import { KEYS, readJson, writeJson } from "./storage";
import type { Checklist } from "./types";

// Saved checklists live in this browser only. Reads are validated, so a
// damaged or hand-edited entry is skipped instead of breaking the page.
export function loadSaved(): Checklist[] {
  return readJson(KEYS.savedChecklists, (v) => parseSaved(v)) ?? [];
}

export function storeSaved(list: Checklist[]): void {
  writeJson(KEYS.savedChecklists, list);
}
