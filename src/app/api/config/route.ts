import { connection } from "next/server";
import { isDemo } from "@/lib/ratelimit";
import { limitsFromEnv } from "@/lib/limits";
import { retentionDays } from "@/lib/retention";

// Runtime settings the page needs. These are read per request on purpose: the
// home page is prerendered at build time, so reading process.env there would
// bake the build machine's settings into the page.
export async function GET() {
  await connection(); // opts out of prerendering, so these are read when asked
  return Response.json({ mock: process.env.VERBATIM_MOCK === "1", demo: isDemo(process.env), retentionDays: retentionDays(process.env), limits: publicLimits() }, { headers: { "Cache-Control": "no-store" } });
}

// The limits a person should know about before they hit them. The global cap is not shown here.
function publicLimits() {
  const l = limitsFromEnv(process.env);
  return { docsPerDay: l.docsPerDay, maxPages: l.maxPages, maxFileMb: Math.round(l.maxFileBytes / 1024 / 1024) };
}
