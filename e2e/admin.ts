import { createClient } from "@supabase/supabase-js";

// Test-side access to the database with the secret key, to check what really happened (a row
// is gone, a file is gone). Only the tests use this; it reads the same .env.local the app does.
try {
  process.loadEnvFile(".env.local");
} catch {
  // rely on the environment
}

export function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("The e2e tests that check the database need NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function rowCount(table: string, column: string, value: string): Promise<number> {
  const { count, error } = await admin().from(table).select("*", { count: "exact", head: true }).eq(column, value);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function filesUnder(folder: string): Promise<number> {
  const sb = admin();
  const top = await sb.storage.from("pdfs").list(folder);
  let n = 0;
  for (const f of top.data ?? []) {
    const inner = await sb.storage.from("pdfs").list(`${folder}/${f.name}`);
    n += inner.data?.length ?? 0;
  }
  return n;
}
