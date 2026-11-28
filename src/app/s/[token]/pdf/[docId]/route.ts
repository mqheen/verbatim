import { z } from "zod";
import { isValidTokenShape } from "@/lib/share";
import { loadShared } from "@/lib/shared-data";
import { adminSupabase } from "@/lib/supabase/admin";

// The PDF of a shared review, only when the owner opted in to sharing it. The token is checked
// first (through the same function the page uses); the document must be one the token's review
// returns with has_pdf set. Only then is the file read, with the secret key, because a signed-out
// visitor has no storage access of their own.
export async function GET(_request: Request, ctx: { params: Promise<{ token: string; docId: string }> }) {
  const { token, docId } = await ctx.params;
  const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!isValidTokenShape(token) || !z.string().uuid().safeParse(docId).success) return notFound();
  const review = await loadShared(token);
  const doc = review?.documents.find((d) => d.id === docId);
  if (!review || !review.include_pdf || !doc?.has_pdf) return notFound();

  const sb = adminSupabase();
  const row = await sb.from("documents").select("storage_path").eq("id", docId).maybeSingle();
  if (!row.data?.storage_path) return notFound();
  const file = await sb.storage.from("pdfs").download(row.data.storage_path as string);
  if (file.error || !file.data) return notFound();
  return new Response(await file.data.arrayBuffer(), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
      "Referrer-Policy": "no-referrer",
    },
  });
}
