import { NextResponse } from "next/server";
import { bad, requireUser } from "@/lib/api-auth";
import { buildExport, zipName, zipStore, type ExportInput, type ZipEntry } from "@/lib/export";
import { adminSupabase } from "@/lib/supabase/admin";

// "Download all my data": a zip with data.json (account, saved checklists, reviews, answers,
// usage) and the uploaded PDFs. Everything is read as the user, so only their own rows are
// there. The PDFs are read with the secret key, but only the paths the user's own document rows
// point to. Share tokens are never exported.
export const maxDuration = 120;

const MAX_BYTES = 300 * 1024 * 1024; // keeps the zip in memory sensible

export async function GET() {
  const a = await requireUser("export");
  if (a instanceof NextResponse) return a;
  const { supabase, user } = a;

  const [profile, checklists, reviews, usage] = await Promise.all([
    supabase.from("profiles").select("display_name, created_at").eq("id", user.id).maybeSingle(),
    supabase.from("checklists").select("name, description, items, updated_at").order("updated_at"),
    supabase.from("reviews").select("id, title, created_at, status, checklist").order("created_at"),
    supabase.from("usage").select("day, model, input_tokens, output_tokens, cost_usd, state").order("day"),
  ]);
  const reviewRows = reviews.data ?? [];
  const ids = reviewRows.map((r) => r.id as string);
  const docs = ids.length ? ((await supabase.from("documents").select("id, review_id, file_name, page_count, size_bytes, created_at, expires_at, storage_path, status, error").in("review_id", ids)).data ?? []) : [];
  const docIds = docs.map((d) => d.id as string);
  const answers = docIds.length ? ((await supabase.from("answers").select("document_id, item_id, status, quotes, dropped_quotes, explanation").in("document_id", docIds)).data ?? []) : [];
  const links = ids.length ? ((await supabase.from("share_links").select("review_id, created_at, expires_at, revoked_at, include_pdf, show_owner").in("review_id", ids)).data ?? []) : [];

  const input: ExportInput = {
    exportedAt: new Date().toISOString(),
    account: { email: user.email, name: profile.data?.display_name ?? user.name, createdAt: profile.data?.created_at ?? null },
    checklists: checklists.data ?? [],
    reviews: reviewRows.map((r) => ({
      id: r.id,
      title: r.title,
      created_at: r.created_at,
      status: r.status,
      checklist: r.checklist,
      documents: docs
        .filter((d) => d.review_id === r.id)
        .map((d) => ({ ...d, answers: answers.filter((x) => x.document_id === d.id).map((x) => ({ item_id: x.item_id, status: x.status, quotes: x.quotes, dropped_quotes: x.dropped_quotes, explanation: x.explanation })) })),
      share_links: links.filter((l) => l.review_id === r.id),
    })),
    usage: (usage.data ?? []).map((u) => ({ ...u, cost_usd: u.cost_usd === null ? null : Number(u.cost_usd) })),
  };

  const entries: ZipEntry[] = [];
  const names = new Map<string, string>();
  const taken = new Set<string>();
  let bytes = 0;
  const sb = adminSupabase();
  for (const r of reviewRows) {
    for (const d of docs.filter((x) => x.review_id === r.id && x.storage_path)) {
      const file = await sb.storage.from("pdfs").download(d.storage_path as string);
      if (file.error || !file.data) continue;
      const data = new Uint8Array(await file.data.arrayBuffer());
      bytes += data.byteLength;
      if (bytes > MAX_BYTES) return bad("Your PDFs are too large to put in one download. Delete some reviews, or ask the site owner to export them.", 413, "too_large");
      const name = zipName(r.title, d.file_name, taken);
      names.set(d.id as string, name);
      entries.push({ name, data });
    }
  }
  entries.unshift({ name: "data.json", data: Buffer.from(JSON.stringify(buildExport(input, names), null, 2), "utf8") });

  const zip = zipStore(entries);
  return new Response(new Uint8Array(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="verbatim-my-data.zip"',
      "Cache-Control": "private, no-store",
    },
  });
}
