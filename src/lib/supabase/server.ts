import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { publicSupabase } from "./config";

// A Supabase client for server components and route handlers that acts AS THE SIGNED-IN
// USER: it carries their session cookie, so row level security applies to everything it does.
export async function serverSupabase(): Promise<SupabaseClient> {
  const store = await cookies();
  const { url, key } = publicSupabase();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Server components cannot set cookies. The proxy refreshes the session instead.
        }
      },
    },
  });
}

export interface CurrentUser {
  id: string;
  email: string | null;
  name: string;
}

// The signed-in user, or null. getClaims() checks the token's signature, so a forged cookie
// does not pass. Always call this (not just "is there a cookie") before trusting a request.
export async function currentUser(supabase?: SupabaseClient): Promise<CurrentUser | null> {
  const s = supabase ?? (await serverSupabase());
  const { data, error } = await s.auth.getClaims();
  const c = data?.claims;
  if (error || !c?.sub) return null;
  const meta = (c.user_metadata ?? {}) as Record<string, unknown>;
  const email = typeof c.email === "string" ? c.email : null;
  const name = String(meta.full_name ?? meta.name ?? (email ? email.split("@")[0] : "") ?? "").slice(0, 100);
  return { id: c.sub, email, name };
}
