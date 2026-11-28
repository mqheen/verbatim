import { connection } from "next/server";
import { isDemo } from "@/lib/ratelimit";
import { retentionDays } from "@/lib/retention";

// Runtime settings the page needs. These are read per request on purpose: the
// home page is prerendered at build time, so reading process.env there would
// bake the build machine's settings into the page.
export async function GET() {
  await connection(); // opts out of prerendering, so these are read when asked
  return Response.json({ mock: process.env.VERBATIM_MOCK === "1", demo: isDemo(process.env), retentionDays: retentionDays(process.env) }, { headers: { "Cache-Control": "no-store" } });
}
