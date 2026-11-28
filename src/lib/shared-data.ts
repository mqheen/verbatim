import "server-only";
import { createClient } from "@supabase/supabase-js";
import { isValidTokenShape } from "./share";
import { publicSupabase } from "./supabase/config";
import type { Readout } from "./readout";

// Reading a shared review. This uses the PUBLISHABLE key and no session at all: a visitor with a
// link is signed out. The only thing it can do is call shared_review(token), a database
// function that returns one review's questions, answers and verified quotes if the token exists,
// is not revoked and has not expired (and nothing else: no user id, no page text, no thrown-out
// explanations). A wrong, revoked or expired token all return null.

export interface SharedAnswer {
  item_id: string;
  status: "found" | "not_found" | "unsupported";
  quotes: { text: string; page: number }[];
  explanation: string;
  readout: Readout[];
}

export interface SharedReview {
  title: string;
  checklist: { items: { id: string; question: string }[] };
  created_at: string;
  owner: string | null; // only when the owner chose to be named
  include_pdf: boolean;
  documents: { id: string; file_name: string; page_count: number; created_at: string; has_pdf: boolean; answers: SharedAnswer[] }[];
}

export async function loadShared(token: unknown): Promise<SharedReview | null> {
  if (!isValidTokenShape(token)) return null;
  const { url, key } = publicSupabase();
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb.rpc("shared_review", { p_token: token });
  if (error || !data) return null;
  return data as SharedReview;
}
