import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminSupabase } from "./supabase/admin";
import { answerRow, mergeChecklistItems, pdfPath, reviewStatus } from "./saved-review";
import type { Checklist, ChecklistItem, DocumentReview } from "./types";

// Saving reviews. These writes use the secret key (service_role), because documents, answers and
// usage are written by the pipeline only (see migration 0001). Every function is handed a
// userId that the route has already established from the session, and every query also
// filters on it, so a mistake in one place cannot write into someone else's account.
// Nothing here logs file names, quotes or text.

export async function createReview(userId: string, title: string, checklist: Checklist): Promise<string> {
  const { data, error } = await adminSupabase().from("reviews").insert({ user_id: userId, title, checklist, status: "running" }).select("id").single();
  if (error || !data) throw new Error("Could not save the review.");
  return data.id as string;
}

export interface NewDocument {
  userId: string;
  reviewId: string;
  fileName: string;
  bytes: Uint8Array;
  pages: string[];
  review: DocumentReview;
  expiresAt: Date;
}

// Stores the PDF, the extracted text and every verified answer for one finished document.
export async function saveDocument(d: NewDocument): Promise<string> {
  const sb = adminSupabase();
  const documentId = crypto.randomUUID();
  const path = pdfPath(d.userId, d.reviewId, documentId);
  const up = await sb.storage.from("pdfs").upload(path, d.bytes, { contentType: "application/pdf" });
  if (up.error) throw new Error("Could not store the PDF.");
  const doc = await sb.from("documents").insert({
    id: documentId,
    review_id: d.reviewId,
    user_id: d.userId,
    file_name: d.fileName.slice(0, 255),
    storage_path: path,
    page_count: d.review.pageCount,
    size_bytes: d.bytes.byteLength,
    pages: d.pages,
    status: "done",
    expires_at: d.expiresAt.toISOString(),
  });
  if (doc.error) {
    await sb.storage.from("pdfs").remove([path]);
    throw new Error("Could not save the document.");
  }
  await saveAnswers(d.userId, documentId, d.review, d.pages);
  await refreshReviewStatus(d.userId, d.reviewId);
  return documentId;
}

// Verified answers for a document. A repeat for the same question replaces the old one.
export async function saveAnswers(userId: string, documentId: string, review: DocumentReview, pages: string[]) {
  const rows = review.answers.map((a) => answerRow(userId, documentId, a, pages));
  if (rows.length === 0) return;
  const { error } = await adminSupabase().from("answers").upsert(rows, { onConflict: "document_id,item_id" });
  if (error) throw new Error("Could not save the answers.");
}

// A document that could not be reviewed (unreadable PDF, scan, model error), recorded so the
// review shows it and can be retried.
export async function saveFailedDocument(d: { userId: string; reviewId: string; fileName: string; sizeBytes: number; error: string; expiresAt: Date }) {
  await adminSupabase().from("documents").insert({
    review_id: d.reviewId,
    user_id: d.userId,
    file_name: d.fileName.slice(0, 255),
    page_count: 0,
    size_bytes: d.sizeBytes,
    status: "error",
    error: d.error.slice(0, 500),
    expires_at: d.expiresAt.toISOString(),
  });
  await refreshReviewStatus(d.userId, d.reviewId);
}

export async function refreshReviewStatus(userId: string, reviewId: string) {
  const sb = adminSupabase();
  const { data } = await sb.from("documents").select("status").eq("review_id", reviewId).eq("user_id", userId);
  const status = reviewStatus((data ?? []).map((r) => r.status as "done" | "error"));
  await sb.from("reviews").update({ status, updated_at: new Date().toISOString() }).eq("id", reviewId).eq("user_id", userId);
}

// New questions asked of a saved review: add them to its checklist snapshot.
export async function addQuestionsToReview(userId: string, reviewId: string, items: ChecklistItem[]) {
  const sb = adminSupabase();
  const { data } = await sb.from("reviews").select("checklist").eq("id", reviewId).eq("user_id", userId).maybeSingle();
  if (!data) return;
  const merged = mergeChecklistItems(data.checklist as Checklist, items);
  await sb.from("reviews").update({ checklist: merged, updated_at: new Date().toISOString() }).eq("id", reviewId).eq("user_id", userId);
}

// Really deletes: the stored PDFs first, then the rows (answers, documents and share links go
// with the review by cascade). `paths` come from rows the caller was allowed to read.
export async function removeFiles(paths: string[]): Promise<void> {
  const clean = paths.filter(Boolean);
  if (clean.length === 0) return;
  const { error } = await adminSupabase().storage.from("pdfs").remove(clean);
  if (error) throw new Error("Could not delete the stored files.");
}

export type { SupabaseClient };
