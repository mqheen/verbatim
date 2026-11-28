import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { counts, documentToReview } from "./saved-review";
import type { SavedWorkspace } from "./saved-view";
import type { Checklist } from "./types";

// Reading saved reviews. Everything here runs as the signed-in user (their client), so row
// level security is what keeps it to their own reviews: asking for someone else's id returns
// nothing, the same as an id that does not exist.

export interface ReviewListItem {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  documents: number;
  found: number;
  notFound: number;
  unsupported: number;
}

export async function listReviews(supabase: SupabaseClient): Promise<ReviewListItem[]> {
  const { data } = await supabase
    .from("reviews")
    .select("id, title, status, created_at, documents(id, status, answers(status))")
    .order("created_at", { ascending: false })
    .limit(200);
  return (data ?? []).map((r) => {
    const docs = (r.documents ?? []) as { status: string; answers: { status: string }[] }[];
    const c = counts(docs.flatMap((d) => d.answers ?? []));
    return { id: r.id, title: r.title, status: r.status, createdAt: r.created_at, documents: docs.length, found: c.found, notFound: c.not_found, unsupported: c.unsupported };
  });
}

// A saved review with its documents, answers and short-lived links to the PDFs (valid for five
// minutes, enough for the page to fetch them as it opens).
export async function loadWorkspace(supabase: SupabaseClient, id: string): Promise<SavedWorkspace | null> {
  const review = await supabase.from("reviews").select("id, title, checklist").eq("id", id).maybeSingle();
  if (!review.data) return null;
  const docs = await supabase.from("documents").select("id, file_name, page_count, pages, status, error, storage_path, created_at, expires_at").eq("review_id", id).order("created_at");
  const rows = docs.data ?? [];
  const ids = rows.map((d) => d.id as string);
  const answers = ids.length ? ((await supabase.from("answers").select("document_id, item_id, status, quotes, dropped_quotes, explanation").in("document_id", ids)).data ?? []) : [];
  const usage = ids.length ? ((await supabase.from("usage").select("document_id, model, input_tokens, output_tokens, cost_usd, latency_ms").in("document_id", ids)).data ?? []) : [];
  const paths = rows.map((d) => d.storage_path as string | null).filter((p): p is string => Boolean(p));
  const signed = paths.length ? ((await supabase.storage.from("pdfs").createSignedUrls(paths, 300)).data ?? []) : [];
  const urlFor = new Map(signed.map((s) => [s.path, s.signedUrl]));

  return {
    reviewId: review.data.id,
    title: review.data.title,
    checklist: review.data.checklist as Checklist,
    documents: rows.map((d) => {
      const u = usage.filter((x) => x.document_id === d.id);
      const cost = u.some((x) => x.cost_usd === null) ? null : u.reduce((n, x) => n + Number(x.cost_usd ?? 0), 0);
      return {
        id: d.id,
        fileName: d.file_name,
        pageCount: d.page_count,
        pages: (d.pages ?? []) as string[],
        review:
          d.status === "done"
            ? documentToReview(
                { file_name: d.file_name, page_count: d.page_count },
                answers.filter((a) => a.document_id === d.id),
                { model: u[0]?.model, inputTokens: u.reduce((n, x) => n + x.input_tokens, 0), outputTokens: u.reduce((n, x) => n + x.output_tokens, 0), costUsd: cost, latencyMs: u.reduce((n, x) => n + x.latency_ms, 0) },
              )
            : null,
        error: d.error,
        pdfUrl: d.storage_path ? (urlFor.get(d.storage_path) ?? null) : null,
        createdAt: d.created_at,
        expiresAt: d.expires_at,
      };
    }),
  };
}
