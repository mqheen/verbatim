import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isTestUserEmail, ledgerPath } from "./test-user";

// Removing throwaway test accounts and everything they own: their stored PDFs, their usage rows, and
// the account itself (which takes their profile, reviews, documents, answers, checklists and share
// links with it). It only ever acts on accounts whose address is a test address, and it checks that
// again right before deleting each one.

try {
  process.loadEnvFile(".env.local");
} catch {
  // rely on the environment
}

export interface TestUser {
  id: string;
  email: string;
  created_at: string;
}

function client(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are needed to find test accounts.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Every test account, optionally only the given ids, or only those created at or after `since`. */
export async function findTestUsers(opts: { ids?: Iterable<string>; since?: Date } = {}): Promise<TestUser[]> {
  const sb = client();
  const want = opts.ids ? new Set(opts.ids) : null;
  const found: TestUser[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`Could not list accounts: ${error.message}`);
    for (const u of data.users) {
      if (!isTestUserEmail(u.email)) continue;
      if (want && !want.has(u.id)) continue;
      if (opts.since && new Date(u.created_at) < opts.since) continue;
      found.push({ id: u.id, email: u.email!, created_at: u.created_at });
    }
    if (data.users.length < 1000) break;
  }
  return found;
}

// The paths of every file under one account's folder. Files sit in {user}/{review}/{document}.pdf.
async function filesOf(sb: SupabaseClient, userId: string): Promise<string[]> {
  const out: string[] = [];
  const top = await sb.storage.from("pdfs").list(userId);
  for (const folder of top.data ?? []) {
    const inner = await sb.storage.from("pdfs").list(`${userId}/${folder.name}`);
    out.push(...(inner.data ?? []).map((f) => `${userId}/${folder.name}/${f.name}`));
  }
  return out;
}

/** Deletes the given test accounts, with their files and usage rows. Returns what it did. */
export async function deleteTestUsers(users: TestUser[]): Promise<{ deleted: number; failed: string[] }> {
  let connection: SupabaseClient | null = null; // made only when there is something to delete
  const sbNow = () => (connection ??= client());
  let deleted = 0;
  const failed: string[] = [];
  for (const u of users) {
    if (!isTestUserEmail(u.email)) {
      failed.push(`${u.id} (not a test address, left alone)`);
      continue;
    }
    try {
      const sb = sbNow();
      const before = await filesOf(sb, u.id);
      if (before.length) await sb.storage.from("pdfs").remove(before);
      // usage rows would otherwise stay behind with no owner (the column is set null on delete)
      await sb.from("usage").delete().eq("user_id", u.id);
      const res = await sb.auth.admin.deleteUser(u.id);
      if (res.error) failed.push(`${u.email}: ${res.error.message}`);
      else deleted++;
      // A review that was still being saved when its test ended can write its PDF after the first
      // pass. Look again, so no file is left behind with no account.
      const late = await filesOf(sb, u.id);
      if (late.length) await sb.storage.from("pdfs").remove(late);
    } catch (err) {
      failed.push(`${u.email}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return { deleted, failed };
}

/** The accounts the e2e server recorded in the ledger. */
export function readLedger(path = ledgerPath()): { id: string; email: string }[] {
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8")
    .split("\n")
    .flatMap((line) => {
      try {
        const o = JSON.parse(line) as { id?: unknown; email?: unknown };
        return typeof o.id === "string" && typeof o.email === "string" ? [{ id: o.id, email: o.email }] : [];
      } catch {
        return [];
      }
    });
}

export function clearLedger(path = ledgerPath()) {
  if (existsSync(path)) writeFileSync(path, "");
}

/** Removes every account in the ledger, then empties it. */
export async function cleanFromLedger(): Promise<{ deleted: number; failed: string[] }> {
  const ids = readLedger().map((e) => e.id);
  if (ids.length === 0) return { deleted: 0, failed: [] };
  const result = await deleteTestUsers(await findTestUsers({ ids }));
  if (result.failed.length === 0) clearLedger();
  return result;
}

/** Files in the private bucket whose first folder is not an existing account: nobody owns them. */
export async function findOrphanFiles(): Promise<string[]> {
  const sb = client();
  const ids = new Set<string>();
  for (let page = 1; ; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`Could not list accounts: ${error.message}`);
    for (const u of data.users) ids.add(u.id);
    if (data.users.length < 1000) break;
  }
  const out: string[] = [];
  const top = await sb.storage.from("pdfs").list("", { limit: 1000 });
  for (const folder of top.data ?? []) if (!ids.has(folder.name)) out.push(...(await filesOf(sb, folder.name)));
  return out;
}

export async function deleteFiles(paths: string[]): Promise<void> {
  const sb = client();
  for (let i = 0; i < paths.length; i += 100) await sb.storage.from("pdfs").remove(paths.slice(i, i + 100));
}

