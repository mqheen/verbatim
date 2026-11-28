import { guessDocType } from "@/lib/doc-type";
import { pdfToPages } from "@/lib/pdf";
import { isDemo } from "@/lib/ratelimit";
import { authConfigured } from "@/lib/supabase/config";
import { currentUser } from "@/lib/supabase/server";

// Reads a PDF's text on the server and returns its page count and a guess at
// the document type. It never calls Claude, so it is free. The page uses it to
// show the page count before a run and to warn if the checklist looks wrong.
export const maxDuration = 60;

const MAX_FILE_BYTES = 20 * 1024 * 1024;

export async function POST(req: Request) {
  // Uploads are off in demo mode, so there is nothing to inspect.
  if (isDemo(process.env)) return Response.json({ error: "Uploads are turned off in this demo." }, { status: 403 });
  // With accounts set up, reading a PDF needs a signed-in user (it costs server time).
  if (authConfigured() && !(await currentUser())) return Response.json({ error: "Sign in with Google to review your own documents.", code: "auth_required" }, { status: 401 });
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ error: "No file uploaded." }, { status: 400 });
    if (file.size > MAX_FILE_BYTES) return Response.json({ error: "File is larger than 20 MB." }, { status: 400 });
    let pages: string[];
    try {
      pages = await pdfToPages(new Uint8Array(await file.arrayBuffer()));
    } catch {
      return Response.json({ error: `Could not read "${file.name}" as a PDF.` }, { status: 400 });
    }
    const hasText = pages.some((p) => p.trim().length > 0);
    return Response.json({ pageCount: pages.length, hasText, docType: hasText ? guessDocType(pages) : null });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
