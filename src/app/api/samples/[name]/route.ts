import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { findSample } from "@/lib/samples";

// Serves the demo PDFs in /samples, and nothing else. The name must exactly
// match an entry in SAMPLES, and the path on disk is built from that entry.
export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  const sample = findSample(name);
  if (!sample) return Response.json({ error: "Sample not found." }, { status: 404 });

  const data = await readFile(join(process.cwd(), "samples", sample.file));
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${sample.file}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
