import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicSupabase } from "./config";

// The ONLY place the secret key is read. It bypasses row level security, so it is used only by
// server code that has already checked who the caller is: writing pipeline results, the quota
// function, sharing, retention, and account deletion. Never import this from a client component.
// A test fails the build if the key's value or this file's name shows up in the browser bundle.
let admin: SupabaseClient | null = null;
export function adminSupabase(): SupabaseClient {
  if (!admin) {
    const secret = process.env.SUPABASE_SECRET_KEY;
    if (!secret) throw new Error("SUPABASE_SECRET_KEY is not set.");
    admin = createClient(publicSupabase().url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return admin;
}
