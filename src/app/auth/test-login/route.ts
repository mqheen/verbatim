import { randomBytes } from "node:crypto";
import { appendFileSync } from "node:fs";
import { NextResponse } from "next/server";
import { testAuthAllowed } from "@/lib/auth-safety";
import { adminSupabase } from "@/lib/supabase/admin";
import { serverSupabase } from "@/lib/supabase/server";

// TEST ONLY. Creates a throwaway user (e2e-...@example.test) and signs the caller in as them, so
// the end-to-end tests can use the app without Google. It does nothing unless
// VERBATIM_E2E_AUTH=1, and it can never run on Vercel or in a production build (see
// testAuthAllowed, which has its own unit test). It answers 404 otherwise, as if it did not exist.
function off() {
  return new NextResponse("Not found", { status: 404 });
}

export async function POST(request: Request) {
  if (!testAuthAllowed(process.env)) return off();
  const body = (await request.json().catch(() => ({}))) as { admin?: boolean };
  const email = `e2e-${randomBytes(6).toString("hex")}@example.test`;
  const password = randomBytes(24).toString("base64url");
  const sb = adminSupabase();
  const { data, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "Test Person" } });
  if (error || !data.user) return NextResponse.json({ error: "could not create the test user" }, { status: 500 });
  // Write the new account down for the clean-up at the end of the run (e2e/global-teardown.ts), so even
  // an account whose test crashed is removed. Only the e2e server has this set.
  const ledger = process.env.E2E_USERS_LEDGER;
  if (ledger) {
    try {
      appendFileSync(ledger, JSON.stringify({ id: data.user.id, email }) + "\n");
    } catch {
      // the clean-up also removes test accounts by when they were created
    }
  }
  if (body.admin) await sb.from("profiles").update({ is_admin: true }).eq("id", data.user.id);
  const supabase = await serverSupabase();
  const signed = await supabase.auth.signInWithPassword({ email, password });
  if (signed.error) return NextResponse.json({ error: "could not sign the test user in" }, { status: 500 });
  return NextResponse.json({ id: data.user.id, email });
}

// Removes the signed-in test user and everything of theirs (rows by cascade, files by hand).
export async function DELETE() {
  if (!testAuthAllowed(process.env)) return off();
  const supabase = await serverSupabase();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  const email = data?.claims?.email;
  if (!id || typeof email !== "string" || !email.startsWith("e2e-") || !email.endsWith("@example.test")) return NextResponse.json({ error: "not a test user" }, { status: 400 });
  const sb = adminSupabase();
  const files = await sb.storage.from("pdfs").list(id);
  // files sit in {user}/{review}/ folders
  for (const f of files.data ?? []) {
    const inner = await sb.storage.from("pdfs").list(`${id}/${f.name}`);
    const paths = (inner.data ?? []).map((x) => `${id}/${f.name}/${x.name}`);
    if (paths.length) await sb.storage.from("pdfs").remove(paths);
  }
  await sb.auth.admin.deleteUser(id);
  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
