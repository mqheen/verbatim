import { randomBytes } from "node:crypto";

// Share links: a long random token in the address. Anyone with the link can read the review
// (questions, answers and verified quotes with page numbers) until the owner revokes it or it
// expires. Nothing else is reachable with it, and a wrong, revoked or expired token all look the
// same: nothing there.

// 32 random bytes as base64url: 43 characters, from a cryptographically secure source, so the
// token cannot be guessed.
export function newShareToken(): string {
  return randomBytes(32).toString("base64url");
}

// The shape every route checks before it asks the database anything.
export function isValidTokenShape(t: unknown): t is string {
  return typeof t === "string" && /^[A-Za-z0-9_-]{43}$/.test(t);
}

export function shareUrl(origin: string, token: string): string {
  return `${origin.replace(/\/$/, "")}/s/${token}`;
}

// null means "until revoked".
export function expiryFromDays(now: Date, days: number | null): string | null {
  if (days === null) return null;
  return new Date(now.getTime() + days * 86_400_000).toISOString();
}

export type LinkStatus = "active" | "revoked" | "expired";

export function linkStatus(link: { revoked_at: string | null; expires_at: string | null }, now: Date): LinkStatus {
  if (link.revoked_at) return "revoked";
  if (link.expires_at && new Date(link.expires_at).getTime() <= now.getTime()) return "expired";
  return "active";
}
