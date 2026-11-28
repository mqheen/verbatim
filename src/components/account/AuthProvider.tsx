"use client";

import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { browserSupabase } from "@/lib/supabase/browser";
import { authConfigured, publicSupabase } from "@/lib/supabase/config";

export interface AuthUser {
  id: string;
  email: string | null;
  name: string;
}

interface AuthState {
  configured: boolean; // sign-in is set up on this copy of the app
  loading: boolean; // still finding out whether someone is signed in
  user: AuthUser | null;
  isAdmin: boolean;
  signIn: (next?: string) => Promise<{ ok: boolean; message?: string }>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState>({ configured: false, loading: false, user: null, isAdmin: false, signIn: async () => ({ ok: false }), signOut: async () => {} });
export const useAuth = () => useContext(Ctx);

function toUser(s: Session | null): AuthUser | null {
  if (!s?.user) return null;
  const meta = (s.user.user_metadata ?? {}) as Record<string, unknown>;
  const email = s.user.email ?? null;
  return { id: s.user.id, email, name: String(meta.full_name ?? meta.name ?? (email ? email.split("@")[0] : "Account")).slice(0, 100) };
}

// Who is signed in, for the account menu and the upload panel. This is for showing the right
// buttons only. The server checks the session itself on every request that matters.
export function AuthProvider({ children }: { children: ReactNode }) {
  const configured = authConfigured();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(configured);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!configured) return;
    const sb = browserSupabase();
    sb.auth.getSession().then(({ data }) => {
      setUser(toUser(data.session));
      setLoading(false);
    });
    const { data } = sb.auth.onAuthStateChange((_event, s) => setUser(toUser(s)));
    return () => data.subscription.unsubscribe();
  }, [configured]);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    let off = false;
    browserSupabase()
      .from("profiles")
      .select("is_admin")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => !off && setIsAdmin(Boolean(data?.is_admin)));
    return () => {
      off = true;
      setIsAdmin(false);
    };
  }, [userId]);

  const signIn = useCallback(async (next = window.location.pathname + window.location.search) => {
    try {
      // Say so plainly if Google sign-in is not turned on in this project, instead of sending
      // the person to an error page on another site.
      const { url, key } = publicSupabase();
      const settings = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } }).then((r) => r.json()).catch(() => null);
      if (settings?.external && settings.external.google === false) return { ok: false, message: "Google sign-in is not turned on for this site yet." };
      const { error } = await browserSupabase().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
      });
      return error ? { ok: false, message: "Could not start Google sign-in. Try again." } : { ok: true };
    } catch {
      return { ok: false, message: "Could not start Google sign-in. Try again." };
    }
  }, []);

  const signOut = useCallback(async () => {
    await browserSupabase().auth.signOut();
    // A full page load, so nothing from the signed-in session stays in memory.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/");
  }, []);

  const value = useMemo(() => ({ configured, loading, user, isAdmin, signIn, signOut }), [configured, loading, user, isAdmin, signIn, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
