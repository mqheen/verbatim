import { z } from "zod";
import { MockClient } from "@/lib/mock";
import { AnthropicClient, type ModelClient } from "@/lib/model";
import { pdfToPages } from "@/lib/pdf";
import { reviewDocument } from "@/lib/review";
import { encodeEvent, type ReviewEvent } from "@/lib/stages";

// One request reviews one PDF. The page sends files one at a time, so a big
// batch never hits a single long request timeout.
export const maxDuration = 300;

const MAX_FILE_BYTES = 20 * 1024 * 1024;

const ChecklistSchema = z.object({
  id: z.string().max(60),
  name: z.string().max(100),
  description: z.string().max(300).default(""),
  items: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9_]{1,40}$/),
        question: z.string().trim().min(3).max(300),
        guidance: z.string().max(300).optional(),
        cuadCategory: z.string().optional(),
      }),
    )
    .min(1)
    .max(25),
});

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
    const file = form.get("file");
    const checklistRaw = form.get("checklist");

    if (!(file instanceof File)) return Response.json({ error: "No file uploaded." }, { status: 400 });
    if (file.size > MAX_FILE_BYTES) return Response.json({ error: "File is larger than 20 MB." }, { status: 400 });
    if (typeof checklistRaw !== "string") return Response.json({ error: "No checklist." }, { status: 400 });

    const parsed = ChecklistSchema.safeParse(JSON.parse(checklistRaw));
    if (!parsed.success) {
      return Response.json({ error: "Checklist is invalid: " + parsed.error.issues[0]?.message }, { status: 400 });
    }
    const ids = parsed.data.items.map((i) => i.id);
    if (new Set(ids).size !== ids.length) {
      return Response.json({ error: "Checklist item ids must be unique." }, { status: 400 });
    }

    // From here the answer is streamed, one JSON event per line, so the page
    // can show each stage when it really starts. Problems with the request
    // itself (above) are plain JSON errors with a status code.
    const bytes = new Uint8Array(await file.arrayBuffer());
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
            throw new Error(`Could not read "${file.name}" as a PDF.`);
          }
          const review = await reviewDocument({ name: file.name, pages }, parsed.data, getClient(), {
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
