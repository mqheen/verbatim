import { NextResponse } from "next/server";
import { z } from "zod";
import { bad, requireUser } from "@/lib/api-auth";
import { expiryFromDays, isValidTokenShape, newShareToken } from "@/lib/share";
import { adminSupabase } from "@/lib/supabase/admin";

const MAX_LINKS_PER_REVIEW = 10;

const Create = z.object({
  reviewId: z.string().uuid(),
  includePdf: z.boolean().default(false), // opt-in: sharing the PDF itself
  showOwner: z.boolean().default(false), // opt-in: showing who shared it
  expiresInDays: z.union([z.literal(7), z.literal(30), z.literal(90), z.null()]).default(null),
});

// The owner's links for one review.
export async function GET(request: Request) {
  const a = await requireUser();
  if (a instanceof NextResponse) return a;
  const reviewId = new URL(request.url).searchParams.get("reviewId") ?? "";
  if (!z.string().uuid().safeParse(reviewId).success) return bad("Bad review id.");
  const { data, error } = await a.supabase.from("share_links").select("token, include_pdf, show_owner, created_at, expires_at, revoked_at").eq("review_id", reviewId).order("created_at", { ascending: false });
  if (error) return bad("Could not load the links.", 500, "db_error");
  return NextResponse.json({ links: data });
}

// Make a link. The token is made here, on the server, from a secure random source (the database
// will not let a client choose one), and only for a review the caller owns.
export async function POST(request: Request) {
  const a = await requireUser("write");
  if (a instanceof NextResponse) return a;
  const body = Create.safeParse(await request.json().catch(() => null));
  if (!body.success) return bad("Choose what to share.");
  const own = await a.supabase.from("reviews").select("id").eq("id", body.data.reviewId).maybeSingle();
  if (!own.data) return bad("Review not found.", 404, "not_found");
  const { count } = await a.supabase.from("share_links").select("token", { count: "exact", head: true }).eq("review_id", body.data.reviewId).is("revoked_at", null);
  if ((count ?? 0) >= MAX_LINKS_PER_REVIEW) return bad(`A review can have up to ${MAX_LINKS_PER_REVIEW} active links. Revoke one first.`, 400, "limit");
  const token = newShareToken();
  const { error } = await adminSupabase().from("share_links").insert({
    token,
    review_id: body.data.reviewId,
    user_id: a.user.id,
    include_pdf: body.data.includePdf,
    show_owner: body.data.showOwner,
    expires_at: expiryFromDays(new Date(), body.data.expiresInDays),
  });
  if (error) return bad("Could not create the link.", 500, "db_error");
  return NextResponse.json({ token });
}

// Revoke: the link stops working at once.
export async function DELETE(request: Request) {
  const a = await requireUser("write");
  if (a instanceof NextResponse) return a;
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (!isValidTokenShape(token)) return bad("Bad link.");
  const { data, error } = await a.supabase.from("share_links").update({ revoked_at: new Date().toISOString() }).eq("token", token).is("revoked_at", null).select("token");
  if (error) return bad("Could not revoke the link.", 500, "db_error");
  if (!data?.length) return bad("Link not found.", 404, "not_found");
  return NextResponse.json({ ok: true });
}
