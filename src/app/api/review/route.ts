import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseChecklist } from "@/lib/checklist-io";
import { MockClient } from "@/lib/mock";
import { AnthropicClient, type ModelClient } from "@/lib/model";
import { pdfToPages } from "@/lib/pdf";
import { clientIp, isDemo, limitConfig, limitMessage, RateLimiter } from "@/lib/ratelimit";
import { reviewDocument } from "@/lib/review";
import { findSample } from "@/lib/samples";
import { authConfigured } from "@/lib/supabase/config";
import { currentUser } from "@/lib/supabase/server";
import { encodeEvent, type ReviewEvent } from "@/lib/stages";

// One request reviews one PDF. The page sends files one at a time, so a big
// batch never hits a single long request timeout.
export const maxDuration = 300;

const MAX_FILE_BYTES = 20 * 1024 * 1024;

// Only used in demo mode. In memory, so see the limits described in ratelimit.ts.
let limiter: RateLimiter | undefined;

function getClient(): ModelClient {
  if (process.env.VERBATIM_MOCK === "1") return new MockClient();
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is not set. Add it to .env.local, or set VERBATIM_MOCK=1 to try the interface.");
  }
  return new AnthropicClient();
}

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const upload = form.get("file");
    const checklistRaw = form.get("checklist");
    const demo = isDemo(process.env);
    const user = authConfigured() && !demo ? await currentUser() : null;
    // Who may upload: in demo mode nobody. With accounts set up, only signed-in people.
    // Everyone else can only review the named samples.
    const samplesOnly = demo || (authConfigured() && !user);

    // The document: an upload (signed-in users), or a named sample. A signed-out request that
    // sends a file is refused, and the sample's path on disk comes from the allowlist in
    // samples.ts, never from the request.
    let fileName: string;
    let bytes: Uint8Array;
    if (samplesOnly) {
      if (upload instanceof File) {
        return demo
          ? Response.json({ error: "Uploads are turned off in this demo. Try one of the sample documents." }, { status: 403 })
          : Response.json({ error: "Sign in with Google to review your own documents.", code: "auth_required" }, { status: 401 });
      }
      const sample = findSample(String(form.get("sample") ?? ""));
      if (!sample) return Response.json({ error: "In this demo you can only review the sample documents." }, { status: 400 });
      fileName = sample.file;
      bytes = new Uint8Array(await readFile(join(process.cwd(), "samples", sample.file)));
    } else {
      if (!(upload instanceof File)) return Response.json({ error: "No file uploaded." }, { status: 400 });
      if (upload.size > MAX_FILE_BYTES) return Response.json({ error: "File is larger than 20 MB." }, { status: 400 });
      fileName = upload.name;
      bytes = new Uint8Array(await upload.arrayBuffer());
    }
    if (typeof checklistRaw !== "string") return Response.json({ error: "No checklist." }, { status: 400 });

    let raw: unknown;
    try {
      raw = JSON.parse(checklistRaw);
    } catch {
      return Response.json({ error: "Checklist is not valid JSON." }, { status: 400 });
    }
    const parsed = parseChecklist(raw);
    if (!parsed.ok) return Response.json({ error: "Checklist is invalid: " + parsed.error }, { status: 400 });

    // Samples-only requests are counted against the in-memory limits. This is the last check
    // before anything that could cost money, and invalid requests never count. A mock run costs
    // nothing, so outside demo mode it is never limited.
    if (samplesOnly && (demo || process.env.VERBATIM_MOCK !== "1")) {
      limiter ??= new RateLimiter(limitConfig(process.env));
      const verdict = limiter.check(clientIp(req.headers));
      if (!verdict.ok) {
        return Response.json({ error: limitMessage(verdict) }, { status: 429, headers: { "Retry-After": String(verdict.retryAfterSec) } });
      }
    }

    // From here the answer is streamed, one JSON event per line, so the page
    // can show each stage when it really starts. Problems with the request
    // itself (above) are plain JSON errors with a status code.
    const mock = process.env.VERBATIM_MOCK === "1";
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
        try {
          send({ type: "stage", stage: "extracting", mock });
          let pages: string[];
          try {
            pages = await pdfToPages(bytes);
          } catch {
            throw new Error(`Could not read "${fileName}" as a PDF.`);
          }
          const review = await reviewDocument({ name: fileName, pages }, parsed.checklist, getClient(), {
            onStage: (stage) => send({ type: "stage", stage, mock }),
            signal: req.signal,
          });
          send({ type: "done", review, pages, mock });
        } catch (err) {
          send({ type: "error", error: err instanceof Error ? err.message : String(err) });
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
    const message = err instanceof Error ? err.message : String(err);
    return Response.json({ error: message }, { status: 500 });
  }
}
