// How long uploaded PDFs and their results are kept. After that they are deleted for good by
// the scheduled job (see app/api/cron/retention). Pure, so it can be tested.

export const RETENTION_DAYS_DEFAULT = 30;
const MS_PER_DAY = 86_400_000;

export function retentionDays(env: Record<string, string | undefined>): number {
  const raw = env.VERBATIM_RETENTION_DAYS;
  const n = Number(raw);
  return raw !== undefined && raw !== "" && Number.isInteger(n) && n >= 1 && n <= 3650 ? n : RETENTION_DAYS_DEFAULT;
}

export function expiryFor(now: Date, days: number): Date {
  return new Date(now.getTime() + days * MS_PER_DAY);
}

export function isExpired(expiresAt: string | Date, now: Date): boolean {
  return new Date(expiresAt).getTime() <= now.getTime();
}

// "Kept for 30 days" for the upload area and the privacy page.
export function retentionText(days: number): string {
  return days === 1 ? "1 day" : `${days} days`;
}

// ---------------------------------------------------------------------------
// The scheduled deletion job.

import { createHash, timingSafeEqual } from "node:crypto";

// The job is protected by a secret that the scheduler sends as "Authorization: Bearer <secret>"
// (Vercel does this for cron jobs when CRON_SECRET is set). With no secret configured the job
// refuses everyone, so it can never be open by accident. The comparison takes the same time
// whatever the guess.
export function cronAuthorized(authorization: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16) return false;
  const given = authorization?.startsWith("Bearer ") ? authorization.slice(7) : "";
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}

export interface ExpiringDocument {
  id: string;
  expires_at: string;
  storage_path: string | null;
}

// Which documents are due for deletion at `now`, and which stored files go with them.
export function dueForDeletion(docs: ExpiringDocument[], now: Date): { ids: string[]; paths: string[] } {
  const due = docs.filter((d) => isExpired(d.expires_at, now));
  return { ids: due.map((d) => d.id), paths: due.flatMap((d) => (d.storage_path ? [d.storage_path] : [])) };
}
