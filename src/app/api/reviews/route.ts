import { NextResponse } from "next/server";
import { z } from "zod";
import { bad, requireUser } from "@/lib/api-auth";
import { parseChecklist } from "@/lib/checklist-io";
import { cleanTitle } from "@/lib/saved-review";
import { createReview } from "@/lib/review-store";

const Body = z.object({ title: z.unknown(), checklist: z.unknown() });

// Starts a saved review for the signed-in user. Each document then adds itself to it as it
// finishes (POST /api/review with the review id).
export async function POST(request: Request) {
  const a = await requireUser("write");
  if (a instanceof NextResponse) return a;
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return bad("Send a title and a checklist.");
  const title = cleanTitle(body.data.title);
  if (!title) return bad("The title must be between 1 and 200 characters.");
  const checklist = parseChecklist(body.data.checklist);
  if (!checklist.ok) return bad("Checklist is invalid: " + checklist.error);
  try {
    return NextResponse.json({ id: await createReview(a.user.id, title, checklist.checklist) });
  } catch {
    return bad("Could not start the review.", 500, "db_error");
  }
}
