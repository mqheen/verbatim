import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authConfigured, publicSupabase } from "@/lib/supabase/config";

// Keeps the sign-in session fresh. Server components cannot write cookies, so this runs first:
// it asks Supabase to validate (and, if needed, refresh) the session and passes the new cookies
// on. It decides nothing about who may see what. Every route checks that itself.
export async function proxy(request: NextRequest) {
  // No sign-in set up, or no session cookie at all: nothing to refresh.
  if (!authConfigured() || !request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) return NextResponse.next();

  let response = NextResponse.next({ request });
  const { url, key } = publicSupabase();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  await supabase.auth.getClaims();
  return response;
}

// Not run for the two upload routes. With a proxy in front of a route, Next.js copies the request
// body into memory and stops at 10 MB, which would cut an upload of up to 20 MB short. Those
// routes read the session themselves (getClaims on the cookie), and every page load that does
// pass through here keeps the session fresh.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|api/review|api/inspect|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
