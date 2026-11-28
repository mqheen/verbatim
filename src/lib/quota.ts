import "server-only";
import { adminSupabase } from "./supabase/admin";
import type { Claim, Limits } from "./limits";

// The server's side of the quota. claim_review_slot (SQL) does the counting and the recording
// in one atomic step, so these functions only call it and then close the reservation it made.
// None of them is given, or logs, anything about the document.

export async function claimSlot(userId: string | null, model: string, limits: Limits): Promise<Claim> {
  const { data, error } = await adminSupabase().rpc("claim_review_slot", {
    p_user: userId,
    p_model: model,
    p_user_daily: userId ? limits.docsPerDay : null,
    p_global_daily: limits.globalDailyCalls,
  });
  if (error || !data) throw new Error("Could not check the daily limit. Try again in a moment.");
  return data as Claim;
}

// The model answered: record what it used.
export async function finishUsage(id: string, u: { model: string; inputTokens: number; outputTokens: number; costUsd: number | null; latencyMs: number }) {
  await adminSupabase()
    .from("usage")
    .update({ state: "done", model: u.model, input_tokens: u.inputTokens, output_tokens: u.outputTokens, cost_usd: u.costUsd, latency_ms: u.latencyMs })
    .eq("id", id);
}

export async function linkUsage(id: string, documentId: string) {
  await adminSupabase().from("usage").update({ document_id: documentId }).eq("id", id);
}

// The model was reached but did not give a usable answer. It still counts, because the call was made.
export async function failUsage(id: string) {
  await adminSupabase().from("usage").update({ state: "failed" }).eq("id", id);
}

// Nothing reached the model, so nothing is counted.
export async function releaseUsage(id: string) {
  await adminSupabase().from("usage").delete().eq("id", id);
}
