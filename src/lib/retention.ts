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
