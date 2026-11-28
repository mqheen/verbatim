import assert from "node:assert/strict";
import { test } from "node:test";
import { expiryFromDays, isValidTokenShape, linkStatus, newShareToken, shareUrl } from "../src/lib/share";

test("a share token is 43 random URL-safe characters, and never repeats", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 500; i++) {
    const t = newShareToken();
    assert.match(t, /^[A-Za-z0-9_-]{43}$/);
    assert.ok(isValidTokenShape(t));
    seen.add(t);
  }
  assert.equal(seen.size, 500);
});

test("only a well-formed token is looked up", () => {
  for (const bad of ["", "abc", "x".repeat(42), "x".repeat(44), "a".repeat(42) + "!", "a".repeat(42) + " ", null, undefined, 5, "../".repeat(15)]) assert.equal(isValidTokenShape(bad), false, String(bad));
  assert.equal(isValidTokenShape("A".repeat(43)), true);
});

test("links read as /s/<token> on the site's own address", () => {
  assert.equal(shareUrl("https://verbatim.example/", "T"), "https://verbatim.example/s/T");
  assert.equal(shareUrl("http://localhost:3000", "T"), "http://localhost:3000/s/T");
});

test("expiry is a number of days ahead, or never", () => {
  const now = new Date("2026-11-28T00:00:00Z");
  assert.equal(expiryFromDays(now, 7), "2026-12-05T00:00:00.000Z");
  assert.equal(expiryFromDays(now, null), null);
});

test("a link is active, revoked or expired", () => {
  const now = new Date("2026-11-28T00:00:00Z");
  assert.equal(linkStatus({ revoked_at: null, expires_at: null }, now), "active");
  assert.equal(linkStatus({ revoked_at: null, expires_at: "2026-12-01T00:00:00Z" }, now), "active");
  assert.equal(linkStatus({ revoked_at: null, expires_at: "2026-11-01T00:00:00Z" }, now), "expired");
  assert.equal(linkStatus({ revoked_at: "2026-11-20T00:00:00Z", expires_at: "2027-01-01T00:00:00Z" }, now), "revoked");
});
