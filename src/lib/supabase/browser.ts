"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicSupabase } from "./config";

// One browser client for the page. It only ever holds the publishable key, and row level
// security decides what it can see.
let client: SupabaseClient | null = null;
export function browserSupabase(): SupabaseClient {
  if (!client) {
    const { url, key } = publicSupabase();
    client = createBrowserClient(url, key);
  }
  return client;
}
