import { z } from "zod";
import type { Checklist, ChecklistItem } from "./types";

// One definition of "a valid checklist", used by the server route and by every
// way a checklist can arrive in the browser: file import, share link, and
// saved lists. Nothing from those sources is used before it passes this.

export const MAX_ITEMS = 25;

export const ChecklistSchema = z.object({
  id: z.string().max(60),
  name: z.string().trim().min(1).max(100),
  description: z.string().max(300).default(""),
  items: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9_]{1,40}$/),
        question: z.string().trim().min(3).max(300),
        guidance: z.string().max(300).optional(),
        cuadCategory: z.string().max(100).optional(),
      }),
    )
    .min(1)
    .max(MAX_ITEMS),
});

export type ParseResult = { ok: true; checklist: Checklist } | { ok: false; error: string };

// Validate a checklist from anywhere. Ids must be unique.
export function parseChecklist(value: unknown): ParseResult {
  const parsed = ChecklistSchema.safeParse(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.length ? ` (${issue.path.join(".")})` : "";
    return { ok: false, error: `${issue?.message ?? "Not a valid checklist"}${where}` };
  }
  const ids = parsed.data.items.map((i) => i.id);
  if (new Set(ids).size !== ids.length) return { ok: false, error: "Question ids must be unique." };
  return { ok: true, checklist: parsed.data };
}

// A checklist that came from outside is the user's own, not a built-in template.
export function asCustom(c: Checklist): Checklist {
  return { ...c, id: "custom" };
}

export function parseChecklistJson(text: string): ParseResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, error: "That file is not valid JSON." };
  }
  const r = parseChecklist(value);
  return r.ok ? { ok: true, checklist: asCustom(r.checklist) } : r;
}

export function exportChecklist(c: Checklist): string {
  return JSON.stringify({ id: c.id, name: c.name, description: c.description, items: c.items }, null, 2) + "\n";
}

// --- share links -------------------------------------------------------------

export const SHARE_PREFIX = "#c=";
const MAX_SHARE_CHARS = 20_000;

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): string {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function encodeShare(c: Checklist): string {
  return SHARE_PREFIX + toBase64Url(JSON.stringify({ id: c.id, name: c.name, description: c.description, items: c.items }));
}

// Read a checklist out of a location hash. Returns null when the hash is not a
// share link at all, and an error when it is one but cannot be trusted.
export function decodeShare(hash: string): ParseResult | null {
  if (!hash.startsWith(SHARE_PREFIX)) return null;
  const payload = hash.slice(SHARE_PREFIX.length);
  if (payload.length === 0 || payload.length > MAX_SHARE_CHARS) return { ok: false, error: "That share link is empty or too long." };
  let value: unknown;
  try {
    value = JSON.parse(fromBase64Url(payload));
  } catch {
    return { ok: false, error: "That share link is damaged." };
  }
  const r = parseChecklist(value);
  return r.ok ? { ok: true, checklist: asCustom(r.checklist) } : r;
}

// --- editing helpers ---------------------------------------------------------

// Move one item. Out-of-range indexes are clamped, and the input is not changed.
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from < 0 || from >= items.length) return items;
  const target = Math.max(0, Math.min(items.length - 1, to));
  if (target === from) return items;
  const next = items.slice();
  const [it] = next.splice(from, 1);
  next.splice(target, 0, it);
  return next;
}

// Put a removed item back where it was (for undo).
export function insertAt<T>(items: T[], index: number, item: T): T[] {
  const next = items.slice();
  next.splice(Math.max(0, Math.min(items.length, index)), 0, item);
  return next;
}

export function setGuidance(items: ChecklistItem[], index: number, guidance: string): ChecklistItem[] {
  return items.map((it, i) => {
    if (i !== index) return it;
    const g = guidance.slice(0, 300);
    const { guidance: _old, ...rest } = it;
    void _old;
    return g.trim() ? { ...rest, guidance: g } : rest;
  });
}

export const LIMIT_MESSAGE = `A review can take up to ${MAX_ITEMS} questions. Remove one to add another.`;

// --- saved checklists --------------------------------------------------------

export const MAX_SAVED = 20;

// Whatever came out of storage, reduced to the valid checklists in it.
export function parseSaved(value: unknown): Checklist[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => {
    const r = parseChecklist(v);
    return r.ok ? [asCustom(r.checklist)] : [];
  });
}

// Add or replace (same name) a saved checklist, newest first, up to the limit.
export function upsertSaved(list: Checklist[], c: Checklist): Checklist[] {
  const name = c.name.trim();
  const rest = list.filter((x) => x.name.trim().toLowerCase() !== name.toLowerCase());
  return [asCustom({ ...c, name }), ...rest].slice(0, MAX_SAVED);
}

export function removeSaved(list: Checklist[], name: string): Checklist[] {
  return list.filter((x) => x.name !== name);
}
