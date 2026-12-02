// Kept apart from saved-results.ts so a page that only needs to print a date does not load the saved
// review data (which is large) into the browser.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "2026-11-28T22:05:19.304Z" becomes "28 Nov 2026" (the UTC date, so it reads the same everywhere).
export function formatSavedDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}
