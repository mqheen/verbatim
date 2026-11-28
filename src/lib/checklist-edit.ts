import { TEMPLATES } from "./templates";
import type { Checklist } from "./types";

// A short id for a new question, unique within the checklist. Ids must match
// the server's rule: lowercase letters, digits, and underscores, up to 40.
export function slug(text: string, taken: Set<string>): string {
  const base = text.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || "item";
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}_${n}`;
  return id;
}

// A fresh, editable copy of a template (falls back to the first template).
export function cloneTemplate(id: string): Checklist {
  const t = TEMPLATES.find((x) => x.id === id) ?? TEMPLATES[0];
  return { ...t, items: t.items.map((i) => ({ ...i })) };
}

export { MAX_ITEMS } from "./checklist-io";
