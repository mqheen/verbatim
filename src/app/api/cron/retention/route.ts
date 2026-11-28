import { NextResponse } from "next/server";
import { cronAuthorized, dueForDeletion, expiryFor, retentionDays } from "@/lib/retention";
import { adminSupabase } from "@/lib/supabase/admin";

// The scheduled deletion job. It removes uploaded PDFs and their results once they are past
// their retention period: the stored files first, then the rows (answers go with their
// document by cascade), then any review left with no documents. It only ever reports counts,
// never names or text. Protected by CRON_SECRET (see vercel.json for the schedule).
export const maxDuration = 120;

const BATCH = 200;

export async function GET(request: Request) {
  if (!cronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  }
  const sb = adminSupabase();
  const now = new Date();
  let documents = 0;
  let files = 0;

  // Loop in batches so a large backlog does not need one huge request.
  for (let round = 0; round < 50; round++) {
    const { data, error } = await sb.from("documents").select("id, expires_at, storage_path").lte("expires_at", now.toISOString()).limit(BATCH);
    if (error) return NextResponse.json({ error: "Could not read expired documents." }, { status: 500 });
    const { ids, paths } = dueForDeletion(data ?? [], now);
    if (ids.length === 0) break;
    if (paths.length) {
      const removed = await sb.storage.from("pdfs").remove(paths);
      // Keep the rows if the files could not be removed, so the next run tries again.
      if (removed.error) return NextResponse.json({ error: "Could not remove stored files.", documents, files }, { status: 500 });
      files += paths.length;
    }
    const del = await sb.from("documents").delete().in("id", ids);
    if (del.error) return NextResponse.json({ error: "Could not delete documents.", documents, files }, { status: 500 });
    documents += ids.length;
  }

  // Reviews that are left empty and are older than the retention period.
  const cutoff = new Date(now.getTime() - (expiryFor(now, retentionDays(process.env)).getTime() - now.getTime()));
  const { data: old } = await sb.from("reviews").select("id, documents(id)").lt("created_at", cutoff.toISOString()).limit(BATCH);
  const emptyIds = (old ?? []).filter((r) => ((r.documents as unknown[]) ?? []).length === 0).map((r) => r.id as string);
  if (emptyIds.length) await sb.from("reviews").delete().in("id", emptyIds);

  return NextResponse.json({ deletedDocuments: documents, deletedFiles: files, deletedEmptyReviews: emptyIds.length });
}
