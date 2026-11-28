// Row level security test. Creates two throwaway users, puts data and a file in user A's
// account, then checks that user B (and a signed-out visitor) can not read, change or delete
// any of it, and that nobody can write what only the server may write. Everything it makes is
// removed at the end, even if a check fails.
//
//   npm run db:rls-test
//
// It talks to the Supabase project in .env.local. It never calls a model. The throwaway users
// have emails that start with "e2e-rls-" and end in @example.test.
import { randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

try {
  process.loadEnvFile(".env.local");
} catch {
  // rely on the shell environment
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !publishable || !secret) {
  console.error("NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY must be set.");
  process.exit(1);
}

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, secret, opts);
const anon = createClient(url, publishable, opts);

let failures = 0;
let checks = 0;
function check(name: string, ok: boolean, detail = "") {
  checks++;
  if (!ok) failures++;
  console.log(`${ok ? "  pass" : "  FAIL"}  ${name}${ok ? "" : detail ? `  (${detail})` : ""}`);
}
const denied = (e: { code?: string; message?: string } | null) => e !== null && (e.code === "42501" || /permission denied|row-level security|not allowed/i.test(e.message ?? ""));

async function makeUser(label: string) {
  const email = `e2e-rls-${label}-${randomBytes(4).toString("hex")}@example.test`;
  const password = randomBytes(18).toString("base64url");
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: `Test ${label}` } });
  if (error || !data.user) throw new Error(`could not create user ${label}: ${error?.message}`);
  const client = createClient(url!, publishable!, opts);
  const signed = await client.auth.signInWithPassword({ email, password });
  if (signed.error) throw new Error(`could not sign in ${label}: ${signed.error.message}`);
  return { id: data.user.id, client };
}

async function main() {
  const created: string[] = [];
  const files: string[] = [];
  try {
    console.log("Creating two throwaway users...");
    const a = await makeUser("a");
    created.push(a.id);
    const b = await makeUser("b");
    created.push(b.id);

    // profile rows come from the sign-up trigger
    const prof = await admin.from("profiles").select("id, display_name, is_admin").in("id", [a.id, b.id]);
    check("a profile row is created for each new user", (prof.data?.length ?? 0) === 2);
    check("new users are not admins", prof.data?.every((p) => p.is_admin === false) ?? false);

    // --- user A's data, written the way the server writes it ---
    const review = await admin.from("reviews").insert({ user_id: a.id, title: "A review", checklist: { id: "c", name: "C", description: "", items: [{ id: "q1", question: "Q one?" }] } }).select("id").single();
    const reviewId = review.data!.id as string;
    const expires = new Date(Date.now() + 86_400_000).toISOString();
    const doc = await admin.from("documents").insert({ review_id: reviewId, user_id: a.id, file_name: "secret.pdf", page_count: 1, size_bytes: 10, pages: ["secret page text"], expires_at: expires }).select("id").single();
    const docId = doc.data!.id as string;
    const path = `${a.id}/${reviewId}/${docId}.pdf`;
    await admin.from("documents").update({ storage_path: path }).eq("id", docId);
    await admin.from("answers").insert({ document_id: docId, user_id: a.id, item_id: "q1", status: "found", quotes: [{ text: "secret quote words here", page: 1 }], explanation: "e" });
    await admin.from("checklists").insert({ user_id: a.id, name: "Mine", items: [{ id: "q1", question: "Q one?" }] });
    const up = await admin.storage.from("pdfs").upload(path, new Blob(["%PDF-1.4 fake"], { type: "application/pdf" }));
    if (!up.error) files.push(path);
    check("setup: the server can store a file for user A", !up.error, up.error?.message);
    const token = randomBytes(32).toString("base64url");
    await admin.from("share_links").insert({ token, review_id: reviewId, user_id: a.id });
    const claim = await admin.rpc("claim_review_slot", { p_user: a.id, p_model: "mock", p_user_daily: 5, p_global_daily: 100 });
    check("setup: the server can claim a quota slot", claim.data?.ok === true, JSON.stringify(claim.error ?? claim.data));

    // --- A can read their own data ---
    for (const t of ["reviews", "documents", "answers", "checklists", "usage", "share_links", "profiles"] as const) {
      const r = await a.client.from(t).select("*");
      check(`A can read their own ${t}`, !r.error && (r.data?.length ?? 0) >= 1, r.error?.message);
    }
    const ownFile = await a.client.storage.from("pdfs").download(path);
    check("A can download their own file", !ownFile.error, ownFile.error?.message);

    // --- B can see nothing of A's ---
    for (const t of ["reviews", "documents", "answers", "checklists", "usage", "share_links"] as const) {
      const r = await b.client.from(t).select("*");
      check(`B reads no ${t} of A's`, !r.error && (r.data?.length ?? 0) === 0, r.error?.message);
    }
    const bProf = await b.client.from("profiles").select("id").eq("id", a.id);
    check("B can not read A's profile", (bProf.data?.length ?? 0) === 0);
    const bFile = await b.client.storage.from("pdfs").download(path);
    check("B can not download A's file", !!bFile.error);
    const bList = await b.client.storage.from("pdfs").list(a.id);
    check("B can not list A's folder", (bList.data?.length ?? 0) === 0);
    const bSign = await b.client.storage.from("pdfs").createSignedUrl(path, 60);
    check("B can not get a signed link to A's file", !!bSign.error || !bSign.data?.signedUrl);

    // --- B can not change or delete A's rows (RLS filters them out: nothing is affected) ---
    const upd = await b.client.from("reviews").update({ title: "hacked" }).eq("id", reviewId).select();
    check("B can not rename A's review", (upd.data?.length ?? 0) === 0);
    const updCl = await b.client.from("checklists").update({ name: "hacked" }).eq("user_id", a.id).select();
    check("B can not edit A's checklist", (updCl.data?.length ?? 0) === 0);
    const updLink = await b.client.from("share_links").update({ revoked_at: new Date().toISOString() }).eq("token", token).select();
    check("B can not revoke A's share link", (updLink.data?.length ?? 0) === 0);
    const del = await b.client.from("reviews").delete().eq("id", reviewId).select();
    check("B can not delete A's review", (del.data?.length ?? 0) === 0);
    const delDoc = await b.client.from("documents").delete().eq("id", docId).select();
    check("B can not delete A's document", (delDoc.data?.length ?? 0) === 0);
    const delFile = await b.client.storage.from("pdfs").remove([path]);
    const stillThere = await admin.storage.from("pdfs").download(path);
    check("B can not delete A's file", (delFile.data?.length ?? 0) === 0 && !stillThere.error);
    const stillRows = await admin.from("reviews").select("title").eq("id", reviewId).single();
    check("A's review is untouched after B's attempts", stillRows.data?.title === "A review");

    // --- B can not attach rows to A's review, or write what only the server writes ---
    const ins1 = await b.client.from("checklists").insert({ user_id: a.id, name: "planted", items: [{ id: "q", question: "Q?" }] });
    check("B can not create a checklist as A", !!ins1.error);
    const ins2 = await b.client.from("documents").insert({ review_id: reviewId, user_id: b.id, file_name: "x.pdf", page_count: 1, size_bytes: 1, expires_at: expires });
    check("B can not add a document to A's review (no insert privilege)", denied(ins2.error), ins2.error?.message);
    const ins3 = await b.client.from("reviews").insert({ user_id: b.id, title: "mine", checklist: {} });
    check("a user can not create a review directly (the server does)", denied(ins3.error), ins3.error?.message);
    const ins4 = await a.client.from("answers").insert({ document_id: docId, user_id: a.id, item_id: "forged", status: "found", quotes: [{ text: "forged verified quote", page: 1 }] });
    check("a user can not write their own answers (no forged 'verified' results)", denied(ins4.error), ins4.error?.message);
    const ins5 = await a.client.from("usage").insert({ user_id: a.id, model: "mock" });
    check("a user can not write usage rows", denied(ins5.error), ins5.error?.message);
    const ins6 = await a.client.from("share_links").insert({ token: randomBytes(32).toString("base64url"), review_id: reviewId, user_id: a.id });
    check("a user can not mint their own share token", denied(ins6.error), ins6.error?.message);
    const upd2 = await a.client.from("documents").update({ pages: ["forged"] }).eq("id", docId);
    check("a user can not edit a document's extracted text", denied(upd2.error), upd2.error?.message);
    const adminSelf = await a.client.from("profiles").update({ is_admin: true }).eq("id", a.id);
    check("a user can not make themselves an admin", denied(adminSelf.error), adminSelf.error?.message);
    const renameSelf = await a.client.from("profiles").update({ display_name: "New name" }).eq("id", a.id).select();
    check("a user can change their display name", (renameSelf.data?.length ?? 0) === 1, renameSelf.error?.message);
    const upl = await a.client.storage.from("pdfs").upload(`${a.id}/direct.pdf`, new Blob(["%PDF"], { type: "application/pdf" }));
    if (!upl.error) files.push(`${a.id}/direct.pdf`);
    check("a user can not upload straight to the bucket (the server checks the quota first)", !!upl.error);

    // --- functions ---
    const q = await b.client.rpc("claim_review_slot", { p_user: b.id, p_model: "mock", p_user_daily: 5, p_global_daily: 100 });
    check("a user can not call the quota function", denied(q.error), q.error?.message);
    const qa = await anon.rpc("claim_review_slot", { p_user: null, p_model: "mock", p_user_daily: 5, p_global_daily: 100 });
    check("a signed-out visitor can not call the quota function", denied(qa.error), qa.error?.message);
    const st = await b.client.rpc("admin_stats");
    check("a non-admin can not call admin_stats", denied(st.error), st.error?.message);
    const sta = await anon.rpc("admin_stats");
    check("a signed-out visitor can not call admin_stats", denied(sta.error), sta.error?.message);

    // --- a signed-out visitor ---
    for (const t of ["reviews", "documents", "answers", "checklists", "usage", "share_links", "profiles"] as const) {
      const r = await anon.from(t).select("*");
      check(`a signed-out visitor is refused on ${t} (no grant, so an error and not just empty)`, denied(r.error), r.error?.message);
    }
    const anonFile = await anon.storage.from("pdfs").download(path);
    check("a signed-out visitor can not download a file", !!anonFile.error);

    // --- shared links ---
    const shared = await anon.rpc("shared_review", { p_token: token });
    check("a valid share token shows the review", shared.data?.title === "A review" && shared.data?.documents?.length === 1);
    check("the shared view has no user id and no page text", !JSON.stringify(shared.data).includes(a.id) && !JSON.stringify(shared.data).includes("secret page text"));
    check("the shared view hides the owner unless they opted in", shared.data?.owner === null);
    const bad = await anon.rpc("shared_review", { p_token: randomBytes(32).toString("base64url") });
    check("a wrong token shows nothing", bad.data === null && !bad.error, bad.error?.message);
    const short = await anon.rpc("shared_review", { p_token: "abc" });
    check("a too-short token shows nothing", short.data === null);
    await a.client.from("share_links").update({ revoked_at: new Date().toISOString() }).eq("token", token);
    const revoked = await anon.rpc("shared_review", { p_token: token });
    check("a revoked token shows nothing", revoked.data === null);

    // --- the quota function is atomic and exact ---
    const results = await Promise.all(Array.from({ length: 8 }, () => admin.rpc("claim_review_slot", { p_user: b.id, p_model: "mock", p_user_daily: 3, p_global_daily: 1000 })));
    const granted = results.filter((r) => r.data?.ok === true).length;
    check("8 simultaneous claims against a limit of 3 grant exactly 3", granted === 3, `granted ${granted}`);
    const refused = results.find((r) => r.data?.ok === false);
    check("a refused claim says which limit and when it resets", refused?.data?.reason === "user_daily" && !!refused?.data?.resets_at);

    // --- the global daily cap counts paid calls only, and is exact ---
    const day = new Date().toISOString().slice(0, 10);
    const paidNow = (await admin.from("usage").select("*", { count: "exact", head: true }).eq("day", day).neq("model", "mock")).count ?? 0;
    const capped = await admin.rpc("claim_review_slot", { p_user: null, p_model: "rls-test-model", p_user_daily: null, p_global_daily: 0 });
    check("a global cap of 0 refuses a paid call", capped.data?.ok === false && capped.data?.reason === "global_daily");
    const g1 = await admin.rpc("claim_review_slot", { p_user: null, p_model: "rls-test-model", p_user_daily: null, p_global_daily: paidNow + 1 });
    const g2 = await admin.rpc("claim_review_slot", { p_user: null, p_model: "rls-test-model", p_user_daily: null, p_global_daily: paidNow + 1 });
    check("the global cap lets exactly the remaining calls through", g1.data?.ok === true && g2.data?.ok === false && g2.data?.reason === "global_daily", JSON.stringify([g1.data, g2.data]));
    const mockThrough = await admin.rpc("claim_review_slot", { p_user: null, p_model: "mock", p_user_daily: null, p_global_daily: 0 });
    check("a mock call does not count toward the global cap", mockThrough.data?.ok === true);
    await admin.from("usage").delete().in("model", ["rls-test-model", "mock"]).is("user_id", null);

    // --- deleting a user removes their data ---
    const gone = await admin.auth.admin.deleteUser(a.id);
    created.splice(created.indexOf(a.id), 1);
    check("deleting a user succeeds", !gone.error, gone.error?.message);
    const left = await admin.from("reviews").select("id").eq("user_id", a.id);
    const leftDocs = await admin.from("documents").select("id").eq("user_id", a.id);
    const leftUsage = await admin.from("usage").select("user_id").eq("id", claim.data?.usage_id);
    check("their reviews and documents are gone with them", (left.data?.length ?? 1) === 0 && (leftDocs.data?.length ?? 1) === 0);
    check("their usage rows stay, with no user attached", leftUsage.data?.length === 1 && leftUsage.data[0].user_id === null);
  } finally {
    console.log("Cleaning up...");
    if (files.length) await admin.storage.from("pdfs").remove(files);
    for (const id of created) await admin.auth.admin.deleteUser(id);
    // usage rows from the test (model 'mock') are removed too
    await admin.from("usage").delete().eq("model", "mock").is("user_id", null);
  }
  console.log(`\n${checks - failures} of ${checks} checks passed.`);
  if (failures > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
