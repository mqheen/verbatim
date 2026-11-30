// What a visitor is told when something fails on the server. Our own messages were written to
// be shown (limits, "Could not save the review.", an unreadable PDF), so they pass through.
// Anything else (a database error, an SDK error, a stack) could carry internals, so it is
// replaced with a plain sentence. The real error is not printed anywhere: logs never hold
// document content, and an error's text can quote it.

const OWN = [
  /^Could not /,
  /^The model (ran out|declined)/,
  /^Cancelled\.$/,
  /^Simulated failure \(mock mode only\)\.$/,
  /^".*" has no extractable text\./,
  /^".*" is too long \(/,
];

export const GENERIC_ERROR = "Something went wrong while reviewing this document. Try again in a moment.";
export const NOT_SET_UP = "This copy of Verbatim is not set up to review documents yet.";

export function publicError(err: unknown, opts: { extra?: string[] } = {}): string {
  const message = err instanceof Error ? err.message : "";
  if (/ANTHROPIC_API_KEY/.test(message)) return NOT_SET_UP;
  if (OWN.some((r) => r.test(message))) return message;
  if (opts.extra?.includes(message)) return message;
  return GENERIC_ERROR;
}
