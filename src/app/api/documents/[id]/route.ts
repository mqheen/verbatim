import { NextResponse } from "next/server";
import { z } from "zod";
import { bad, requireUser } from "@/lib/api-auth";
import { refreshReviewStatus, removeFiles } from "@/lib/review-store";

// Delete one document from a review: its stored PDF, then its row and answers.
export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await requireUser("write");
  if (a instanceof NextResponse) return a;
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) return bad("Bad id.");
  const doc = await a.supabase.from("documents").select("storage_path, review_id").eq("id", id).maybeSingle();
  if (!doc.data) return bad("Document not found.", 404, "not_found");
  try {
    if (doc.data.storage_path) await removeFiles([doc.data.storage_path as string]);
  } catch {
    return bad("Could not delete the stored file. Nothing was deleted. Try again.", 500, "storage_error");
  }
  const { error } = await a.supabase.from("documents").delete().eq("id", id);
  if (error) return bad("Could not delete the document.", 500, "db_error");
  await refreshReviewStatus(a.user.id, doc.data.review_id as string);
  return NextResponse.json({ ok: true });
}
