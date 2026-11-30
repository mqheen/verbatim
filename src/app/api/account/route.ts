import { NextResponse } from "next/server";
import { z } from "zod";
import { bad, requireUser } from "@/lib/api-auth";
import { adminSupabase } from "@/lib/supabase/admin";

// Delete the account and everything in it. In this order: every stored file, then the sign-in
// user, which removes the rows with it (profile, checklists, reviews, documents, answers and share
// links go by cascade; usage rows stay without any user attached, holding only counts and cost).
// If the files cannot be removed, the account is kept, so nothing is left behind orphaned.
const Body = z.object({ confirm: z.literal("delete my account") });

async function removeAllFiles(userId: string) {
  const sb = adminSupabase();
  const paths: string[] = [];
  for (let offset = 0; ; offset += 100) {
    const reviews = await sb.storage.from("pdfs").list(userId, { limit: 100, offset });
    if (reviews.error) throw new Error("list failed");
    for (const folder of reviews.data ?? []) {
      for (let o = 0; ; o += 100) {
        const files = await sb.storage.from("pdfs").list(`${userId}/${folder.name}`, { limit: 100, offset: o });
        if (files.error) throw new Error("list failed");
        paths.push(...(files.data ?? []).map((f) => `${userId}/${folder.name}/${f.name}`));
        if ((files.data?.length ?? 0) < 100) break;
      }
    }
    if ((reviews.data?.length ?? 0) < 100) break;
  }
  for (let i = 0; i < paths.length; i += 100) {
    const removed = await sb.storage.from("pdfs").remove(paths.slice(i, i + 100));
    if (removed.error) throw new Error("remove failed");
  }
}

export async function DELETE(request: Request) {
  const a = await requireUser("write");
  if (a instanceof NextResponse) return a;
  if (!Body.safeParse(await request.json().catch(() => null)).success) return bad('Type "delete my account" to confirm.');
  try {
    await removeAllFiles(a.user.id);
  } catch {
    return bad("Could not delete your stored files, so nothing was deleted. Try again.", 500, "storage_error");
  }
  const { error } = await adminSupabase().auth.admin.deleteUser(a.user.id);
  if (error) return bad("Could not delete the account. Try again.", 500, "auth_error");
  await a.supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
