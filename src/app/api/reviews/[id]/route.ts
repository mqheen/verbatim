import { NextResponse } from "next/server";
import { z } from "zod";
import { bad, requireUser } from "@/lib/api-auth";
import { removeFiles } from "@/lib/review-store";
import { cleanTitle } from "@/lib/saved-review";

const Id = z.string().uuid();

// Rename a review. Runs as the user, so row level security is what makes it theirs alone.
export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await requireUser("write");
  if (a instanceof NextResponse) return a;
  const { id } = await ctx.params;
  if (!Id.safeParse(id).success) return bad("Bad id.");
  const body = (await request.json().catch(() => null)) as { title?: unknown } | null;
  const title = cleanTitle(body?.title);
  if (!title) return bad("The title must be between 1 and 200 characters.");
  const { data, error } = await a.supabase.from("reviews").update({ title }).eq("id", id).select("id");
  if (error) return bad("Could not rename the review.", 500, "db_error");
  if (!data?.length) return bad("Review not found.", 404, "not_found");
  return NextResponse.json({ ok: true });
}

// Delete a review for real: its stored PDFs first, then its rows (documents, answers and share
// links go with it). If the files can not be removed, the rows stay, so nothing is left orphaned.
export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await requireUser("write");
  if (a instanceof NextResponse) return a;
  const { id } = await ctx.params;
  if (!Id.safeParse(id).success) return bad("Bad id.");
  const review = await a.supabase.from("reviews").select("id").eq("id", id).maybeSingle();
  if (!review.data) return bad("Review not found.", 404, "not_found");
  const docs = await a.supabase.from("documents").select("storage_path").eq("review_id", id);
  try {
    await removeFiles((docs.data ?? []).map((d) => d.storage_path as string));
  } catch {
    return bad("Could not delete the stored files. Nothing was deleted. Try again.", 500, "storage_error");
  }
  const { error } = await a.supabase.from("reviews").delete().eq("id", id);
  if (error) return bad("Could not delete the review.", 500, "db_error");
  return NextResponse.json({ ok: true });
}
