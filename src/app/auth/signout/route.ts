import { NextResponse } from "next/server";
import { authConfigured } from "@/lib/supabase/config";
import { serverSupabase } from "@/lib/supabase/server";

export async function POST(request: Request) {
  if (authConfigured()) {
    const supabase = await serverSupabase();
    await supabase.auth.signOut();
  }
  return NextResponse.redirect(new URL("/", request.url), 303);
}
