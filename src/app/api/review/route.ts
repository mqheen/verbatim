import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { z } from "zod";
import { checkIpUpload, waitMessage } from "@/lib/action-limits";
import { requireUser } from "@/lib/api-auth";
import { parseChecklist } from "@/lib/checklist-io";
import { MockClient } from "@/lib/mock";
import { AnthropicClient, type ModelClient } from "@/lib/model";
import { pdfToPages } from "@/lib/pdf";
import { publicError } from "@/lib/public-error";
import { checkDocument, claimMessage, limitsFromEnv } from "@/lib/limits";
import { failUsage, finishUsage, linkUsage, claimSlot, releaseUsage } from "@/lib/quota";
import { clientIp, isDemo, limitConfig, limitMessage, RateLimiter } from "@/lib/ratelimit";
import { expiryFor, retentionDays } from "@/lib/retention";
import { reviewDocument } from "@/lib/review";
import { addQuestionsToReview, createReview, saveAnswers, saveDocument, saveFailedDocument } from "@/lib/review-store";
import { defaultTitle } from "@/lib/saved-review";
import { findSample } from "@/lib/samples";
import { encodeEvent, type ReviewEvent } from "@/lib/stages";
import { authConfigured } from "@/lib/supabase/config";

// One request reviews one PDF. The page sends files one at a time, so a big
// batch never hits a single long request timeout.
export const maxDuration = 300;

// Only used for signed-out sample reviews and in demo mode. In memory, so see the limits
// described in ratelimit.ts.
let limiter: RateLimiter | undefined;

const Uuid = z.string().uuid();

// A refusal because of a limit (page count, scan, daily quota). It is shown as is, and the
// document is not saved as a failure.
class LimitError extends Error {}

function getClient(): ModelClient {
  if (process.env.VERBATIM_MOCK === "1") return new MockClient();
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is not set. Add it to .env.local, or set VERBATIM_MOCK=1 to try the interface.");
  }
  return new AnthropicClient();
}

const json = (body: Record<string, unknown>, status: number, headers?: Record<string, string>) => Response.json(body, { status, headers });

// What this request is reviewing:
//   a sample           signed out (or demo mode): a named sample, never a path or a file
//   an upload          signed in: a PDF, saved to the account
//   a saved document   signed in, "documentId": new questions for a document already saved
type Source =
  | { kind: "sample"; fileName: string; bytes: Uint8Array }
  | { kind: "upload"; fileName: string; bytes: Uint8Array; reviewId: string | null }
  | { kind: "saved"; fileName: string; pages: string[]; pageCount: number; documentId: string; reviewId: string };

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const upload = form.get("file");
    const checklistRaw = form.get("checklist");
    const demo = isDemo(process.env);

    // Who is asking. In demo mode nobody uploads. With accounts set up, only signed-in people do.
    let account: { supabase: SupabaseClient; userId: string } | null = null;
    if (authConfigured() && !demo) {
      const a = await requireUser("upload");
      if (a instanceof NextResponse) {
        // Not signed in is handled below (samples only). Too many requests is refused here.
        if (a.status === 429) return a;
      } else {
        const ip = checkIpUpload(clientIp(req.headers));
        if (!ip.ok) return json({ error: waitMessage(ip.retryAfterSec), code: "rate_limited" }, 429, { "Retry-After": String(ip.retryAfterSec) });
        account = { supabase: a.supabase, userId: a.user.id };
      }
    }
    const samplesOnly = demo || (authConfigured() && !account);

    let source: Source;
    if (samplesOnly) {
      // With accounts on, a signed-out visitor cannot start a review at all, not even of a sample:
      // the samples' saved results are shown by the page with no request, so nothing is lost. This
      // check comes before anything that costs money (the usage claim, the model). Demo mode has no
      // accounts and keeps its own limits.
      if (!demo) return json({ error: "Sign in to run a review. The saved results of the samples are free to look at.", code: "auth_required" }, 401);
      if (upload instanceof File || form.get("documentId")) {
        return json({ error: "Uploads are turned off in this demo. Try one of the sample documents." }, 403);
      }
      const sample = findSample(String(form.get("sample") ?? ""));
      if (!sample) return json({ error: "In this demo you can only review the sample documents." }, 400);
      source = { kind: "sample", fileName: sample.file, bytes: new Uint8Array(await readFile(join(process.cwd(), "samples", sample.file))) };
    } else if (typeof form.get("documentId") === "string" && form.get("documentId") !== "") {
      // New questions for a document that is already saved. The page text comes from the database,
      // read as the user, so row level security decides whether it is theirs.
      const documentId = String(form.get("documentId"));
      if (!Uuid.safeParse(documentId).success) return json({ error: "Bad document id." }, 400);
      const { data } = await account!.supabase.from("documents").select("id, review_id, file_name, page_count, pages").eq("id", documentId).maybeSingle();
      if (!data) return json({ error: "Document not found." }, 404);
      source = { kind: "saved", fileName: data.file_name, pages: data.pages as string[], pageCount: data.page_count, documentId, reviewId: data.review_id };
    } else {
      if (!(upload instanceof File)) return json({ error: "No file uploaded." }, 400);
      const tooBig = checkDocument({ sizeBytes: upload.size }, limitsFromEnv(process.env));
      if (!tooBig.ok) return json({ error: tooBig.message, code: tooBig.reason }, 400);
      let reviewId: string | null = null;
      const rid = form.get("reviewId");
      if (typeof rid === "string" && rid !== "") {
        if (!Uuid.safeParse(rid).success) return json({ error: "Bad review id." }, 400);
        const own = await account!.supabase.from("reviews").select("id").eq("id", rid).maybeSingle();
        if (!own.data) return json({ error: "Review not found." }, 404);
        reviewId = rid;
      }
      source = { kind: "upload", fileName: upload.name, bytes: new Uint8Array(await upload.arrayBuffer()), reviewId };
    }
    if (typeof checklistRaw !== "string") return json({ error: "No checklist." }, 400);

    let raw: unknown;
    try {
      raw = JSON.parse(checklistRaw);
    } catch {
      return json({ error: "Checklist is not valid JSON." }, 400);
    }
    const parsed = parseChecklist(raw);
    if (!parsed.ok) return json({ error: "Checklist is invalid: " + parsed.error }, 400);

    // Samples-only requests are counted against the in-memory limits. This is the last check
    // before anything that could cost money, and invalid requests never count. A mock run costs
    // nothing, so outside demo mode it is never limited.
    if (samplesOnly && (demo || process.env.VERBATIM_MOCK !== "1")) {
      limiter ??= new RateLimiter(limitConfig(process.env));
      const verdict = limiter.check(clientIp(req.headers));
      if (!verdict.ok) {
        return json({ error: limitMessage(verdict) }, 429, { "Retry-After": String(verdict.retryAfterSec) });
      }
    }

    // From here the answer is streamed, one JSON event per line, so the page
    // can show each stage when it really starts. Problems with the request
    // itself (above) are plain JSON errors with a status code.
    const mock = process.env.VERBATIM_MOCK === "1";
    const expiresAt = expiryFor(new Date(), retentionDays(process.env));
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const enc = new TextEncoder();
        const send = (e: ReviewEvent) => {
          try {
            controller.enqueue(enc.encode(encodeEvent(e)));
          } catch {
            // the page went away; nothing to tell
          }
        };
        // The review this document belongs to, once it is known (signed-in uploads).
        let reviewId: string | null = source.kind === "upload" ? source.reviewId : source.kind === "saved" ? source.reviewId : null;
        // The reservation in the usage table (see below), once there is one, and whether the model was reached.
        let usageId: string | null = null;
        let modelReached = false;
        try {
          send({ type: "stage", stage: "extracting", mock });
          let pages: string[];
          if (source.kind === "saved") pages = source.pages;
          else {
            try {
              // A copy: reading the PDF hands its buffer to a worker, which would leave the original
              // empty, and the original is what gets stored.
              pages = await pdfToPages(source.bytes.slice());
            } catch {
              throw new Error(`Could not read "${source.fileName}" as a PDF.`);
            }
          }
          // Checks that cost nothing: page count, and that there is text to read at all.
          const limits = limitsFromEnv(process.env);
          if (source.kind !== "sample") {
            const ok = checkDocument({ sizeBytes: source.kind === "upload" ? source.bytes.byteLength : 0, pages }, limits);
            if (!ok.ok) throw new LimitError(ok.message);
          }

          // The daily limits, checked and recorded in one atomic step in the database BEFORE the
          // model is called, so two requests arriving together cannot both slip under a limit.
          const client = getClient();
          if (authConfigured()) {
            const claim = await claimSlot(account?.userId ?? null, client.model, limits);
            if (!claim.ok) throw new LimitError(claimMessage(claim, new Date()));
            usageId = claim.usage_id;
          }

          const review = await reviewDocument({ name: source.fileName, pages }, parsed.checklist, client, {
            onStage: (stage) => {
              if (stage === "waiting") modelReached = true;
              send({ type: "stage", stage, mock });
            },
            signal: req.signal,
          });
          if (usageId) await finishUsage(usageId, review.usage);

          let documentId: string | undefined;
          if (account && source.kind === "upload") {
            reviewId ??= await createReview(account.userId, defaultTitle([source.fileName]), parsed.checklist);
            documentId = await saveDocument({ userId: account.userId, reviewId, fileName: source.fileName, bytes: source.bytes, pages, review, expiresAt });
            if (usageId) await linkUsage(usageId, documentId);
          } else if (account && source.kind === "saved") {
            await saveAnswers(account.userId, source.documentId, review, pages);
            await addQuestionsToReview(account.userId, source.reviewId, parsed.checklist.items);
            documentId = source.documentId;
            if (usageId) await linkUsage(usageId, documentId);
          }
          send({ type: "done", review, pages, mock, documentId, reviewId: documentId ? (reviewId ?? undefined) : undefined });
        } catch (err) {
          // Our own refusals are shown as written; anything else is replaced, so internals never reach the page.
          const message = err instanceof LimitError ? err.message : publicError(err);
          // A call that failed before reaching the model costs nothing and is released. One that
          // reached the model still counts, because the request was made.
          if (usageId) {
            try {
              await (modelReached ? failUsage(usageId) : releaseUsage(usageId));
            } catch {
              // best effort
            }
          }
          // A signed-in upload that fails is kept in the review as a failed document, so it can be retried.
          if (account && source.kind === "upload" && !(err instanceof LimitError)) {
            try {
              reviewId ??= await createReview(account.userId, defaultTitle([source.fileName]), parsed.checklist);
              await saveFailedDocument({ userId: account.userId, reviewId, fileName: source.fileName, sizeBytes: source.bytes.byteLength, error: message, expiresAt });
            } catch {
              // saving the failure is best effort
            }
          }
          send({ type: "error", error: message });
        } finally {
          try {
            controller.close();
          } catch {
            // already closed
          }
        }
      },
    });
    return new Response(stream, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
  } catch (err) {
    return Response.json({ error: publicError(err) }, { status: 500 });
  }
}
