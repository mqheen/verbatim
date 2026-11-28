import { NextResponse } from "next/server";
import { safeNext } from "@/lib/auth-safety";
import { authConfigured } from "@/lib/supabase/config";
import { serverSupabase } from "@/lib/supabase/server";

// Where Google sends people back to (through Supabase). Swaps the one-time code for a session
// cookie, then goes to a path on this site. Anything that goes wrong lands on the home page with
// a short reason, which the page shows as a message.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = safeNext(url.searchParams.get("next"));
  const back = (query: string) => NextResponse.redirect(new URL(`/${query}`, url.origin));

  if (!authConfigured()) return back("?auth=unavailable");
  // The person closed or cancelled the Google window.
  if (url.searchParams.get("error")) return back(url.searchParams.get("error") === "access_denied" ? "?auth=cancelled" : "?auth=failed");
  const code = url.searchParams.get("code");
  if (!code) return back("?auth=failed");

  const supabase = await serverSupabase();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return back("?auth=failed");
  return NextResponse.redirect(new URL(next, url.origin));
}
