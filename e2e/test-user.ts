import { tmpdir } from "node:os";
import { join } from "node:path";

// Which accounts are throwaway test accounts. The test-only login (/auth/test-login) makes
// e2e-<hex>@example.test, and scripts/rls-test.ts makes e2e-rls-<hex>@example.test. Nothing that signs
// in with Google can have an @example.test address, and cleanup refuses to touch any account that does
// not match this exactly, so a real account can never be removed by it.
const TEST_EMAIL = /^e2e-[a-z0-9-]+@example\.test$/;

export function isTestUserEmail(email: string | null | undefined): boolean {
  return typeof email === "string" && TEST_EMAIL.test(email);
}

// The ledger: one line per test account the e2e server created ({"id": ..., "email": ...}). The server
// writes it (only when it is the test-only login), and the end of every run reads it to know exactly
// which accounts to remove. It lives in the system temp folder so it survives a run that crashes, and
// the next run clears up after it.
export function ledgerPath(env: Record<string, string | undefined> = process.env): string {
  return env.E2E_USERS_LEDGER || join(tmpdir(), "verbatim-e2e-created-users.jsonl");
}
