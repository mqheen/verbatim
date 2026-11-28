// Two small safety checks for sign-in, kept pure so they can be tested.

// Where to go after sign-in. Only a path on this site is allowed, so a crafted link cannot
// send someone somewhere else after they sign in (an open redirect).
export function safeNext(raw: string | null | undefined): string {
  if (!raw) return "/";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || /[\u0000-\u001f]/.test(raw)) return "/";
  try {
    const u = new URL(raw, "http://local.invalid");
    return u.origin === "http://local.invalid" ? u.pathname + u.search + u.hash : "/";
  } catch {
    return "/";
  }
}

// The test-only login, used by the end-to-end tests. It must be impossible to turn on in
// production: it needs an explicit variable AND refuses on Vercel and in a production build,
// whatever the variable says.
export function testAuthAllowed(env: Record<string, string | undefined>): boolean {
  if (env.VERBATIM_E2E_AUTH !== "1") return false;
  if (env.VERCEL || env.VERCEL_ENV || env.VERCEL_URL) return false;
  if (env.NODE_ENV === "production") return false;
  return true;
}
