import { NextResponse } from "next/server";
import { z } from "zod";
import { bad, requireUser } from "@/lib/api-auth";
import { parseChecklist } from "@/lib/checklist-io";

// The user's saved checklists. These use the user's own session, so row level security is what
// limits every query to their own rows. Input is validated with the same schema as everywhere
// else a checklist comes in.
const MAX_SAVED = 50;

export async function GET() {
  const a = await requireUser();
  if (a instanceof NextResponse) return a;
  const { data, error } = await a.supabase.from("checklists").select("id, name, description, items, updated_at").order("updated_at", { ascending: false });
  if (error) return bad("Could not load your checklists.", 500, "db_error");
  return NextResponse.json({ checklists: data });
}

const Body = z.object({ checklist: z.unknown().optional(), checklists: z.array(z.unknown()).max(MAX_SAVED).optional() });

// POST { checklist } saves one (same name replaces); POST { checklists: [...] } imports several.
export async function POST(request: Request) {
  const a = await requireUser("write");
  if (a instanceof NextResponse) return a;
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return bad("Send a checklist.");
  const incoming = parsed.data.checklists ?? (parsed.data.checklist ? [parsed.data.checklist] : []);
  if (incoming.length === 0) return bad("Send a checklist.");

  const { count } = await a.supabase.from("checklists").select("id", { count: "exact", head: true });
  const { data: existing } = await a.supabase.from("checklists").select("id, name");
  const byName = new Map((existing ?? []).map((r) => [String(r.name).toLowerCase(), r.id as string]));
  let saved = 0;
  let total = count ?? 0;
  for (const raw of incoming) {
    const c = parseChecklist(raw);
    if (!c.ok) return bad("Checklist is invalid: " + c.error);
    const row = { user_id: a.user.id, name: c.checklist.name, description: c.checklist.description, items: c.checklist.items, updated_at: new Date().toISOString() };
    const id = byName.get(c.checklist.name.toLowerCase());
    if (id) {
      const { error } = await a.supabase.from("checklists").update(row).eq("id", id);
      if (error) return bad("Could not save the checklist.", 500, "db_error");
    } else {
      if (total >= MAX_SAVED) return bad(`You can save up to ${MAX_SAVED} checklists. Delete one first.`, 400, "limit");
      const { error } = await a.supabase.from("checklists").insert(row);
      if (error) return bad("Could not save the checklist.", 500, "db_error");
      total++;
    }
    saved++;
  }
  return NextResponse.json({ saved });
}

export async function DELETE(request: Request) {
  const a = await requireUser("write");
  if (a instanceof NextResponse) return a;
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!z.string().uuid().safeParse(id).success) return bad("Bad id.");
  const { error } = await a.supabase.from("checklists").delete().eq("id", id);
  if (error) return bad("Could not delete the checklist.", 500, "db_error");
  return NextResponse.json({ ok: true });
}
