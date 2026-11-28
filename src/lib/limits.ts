// The limits that protect the owner's API spending, and the plain messages for them. The
// decisions are pure functions so they can be tested. The one thing that must be atomic (two
// requests at once both slipping under the daily limit) is done in SQL by claim_review_slot,
// which takes a lock, counts and records in one step; this file only reads its answer.

export interface Limits {
  docsPerDay: number; // reviewed documents per signed-in user per UTC day
  maxPages: number; // pages in one document
  maxFileBytes: number;
  globalDailyCalls: number; // paid model calls per UTC day across everyone
}

export const LIMIT_DEFAULTS = { docsPerDay: 10, maxPages: 60, maxFileMb: 20 } as const;

import { globalDailyCalls } from "./budget";

function posInt(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return raw !== undefined && raw !== "" && Number.isInteger(n) && n >= 1 ? n : fallback;
}

export function limitsFromEnv(env: Record<string, string | undefined>): Limits {
  return {
    docsPerDay: posInt(env.VERBATIM_LIMIT_DOCS_PER_DAY, LIMIT_DEFAULTS.docsPerDay),
    maxPages: posInt(env.VERBATIM_LIMIT_PAGES, LIMIT_DEFAULTS.maxPages),
    maxFileBytes: posInt(env.VERBATIM_LIMIT_FILE_MB, LIMIT_DEFAULTS.maxFileMb) * 1024 * 1024,
    globalDailyCalls: globalDailyCalls(env),
  };
}

export type DocumentCheck = { ok: true } | { ok: false; reason: "file_size" | "pages" | "no_text"; message: string };

const mb = (bytes: number) => Math.round((bytes / 1024 / 1024) * 10) / 10;

// Checks on one document before any money is spent: its size, its page count, and that it has
// text to read.
export function checkDocument(doc: { sizeBytes: number; pages?: string[] }, limits: Limits): DocumentCheck {
  if (doc.sizeBytes > limits.maxFileBytes) return { ok: false, reason: "file_size", message: `That file is ${mb(doc.sizeBytes)} MB. The limit is ${mb(limits.maxFileBytes)} MB.` };
  if (doc.pages) {
    if (doc.pages.length > limits.maxPages) return { ok: false, reason: "pages", message: `That document has ${doc.pages.length} pages. The limit is ${limits.maxPages} pages.` };
    if (doc.pages.every((p) => p.trim().length === 0)) {
      return {
        ok: false,
        reason: "no_text",
        message: "This PDF has no text Verbatim can read. It looks like a scan (a picture of pages), and reading scans is not supported yet. A PDF saved or exported from a word processor will work.",
      };
    }
  }
  return { ok: true };
}

// The answer of claim_review_slot, as the SQL function returns it.
export type Claim =
  | { ok: true; usage_id: string; user_used: number; user_limit: number | null; resets_at: string }
  | { ok: false; reason: "user_daily" | "global_daily"; used: number; limit: number; resets_at: string };

// "in 5 hours", "in 40 minutes", "in less than a minute".
export function untilText(resetsAt: string | Date, now: Date): string {
  const ms = new Date(resetsAt).getTime() - now.getTime();
  if (ms < 60_000) return "in less than a minute";
  const minutes = Math.round(ms / 60_000);
  if (minutes < 90) return `in ${minutes} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.round(minutes / 60);
  return `in ${hours} hours`;
}

export function resetClock(resetsAt: string | Date): string {
  const d = new Date(resetsAt);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")} UTC`;
}

// What to tell someone who hit a limit: which one, and when it resets.
export function claimMessage(c: Extract<Claim, { ok: false }>, now: Date): string {
  const when = `It resets at ${resetClock(c.resets_at)} (${untilText(c.resets_at, now)}).`;
  return c.reason === "user_daily"
    ? `You have used your ${c.limit} documents for today. ${when}`
    : `Verbatim has reached its daily limit for reviewing new documents, which keeps the running cost under control. ${when} The sample documents still work.`;
}

// For the Usage page: what is left today.
export function allowance(used: number, limit: number) {
  const left = Math.max(0, limit - used);
  return { used, limit, left, exhausted: left === 0 };
}
