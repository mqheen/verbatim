import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { authConfigured } from "./supabase/config";
import { currentUser, serverSupabase, type CurrentUser } from "./supabase/server";

// The first thing every route that needs an account does. It answers 401 with a stable code
// (the page turns it into "Your session expired. Sign in again.") unless there is a valid
// session, and otherwise hands back a client that acts as that user (so RLS applies) and who
// they are. Ownership of a specific row is still checked by the query itself.
export async function requireUser(): Promise<{ supabase: SupabaseClient; user: CurrentUser } | NextResponse> {
  if (!authConfigured()) return NextResponse.json({ error: "Accounts are not set up on this copy of the app.", code: "auth_unavailable" }, { status: 503 });
  const supabase = await serverSupabase();
  const user = await currentUser(supabase);
  if (!user) return NextResponse.json({ error: "Your session expired. Sign in again.", code: "auth_required" }, { status: 401 });
  return { supabase, user };
}

export function bad(message: string, status = 400, code = "bad_request") {
  return NextResponse.json({ error: message, code }, { status });
}
