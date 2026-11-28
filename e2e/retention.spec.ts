import { expect, signIn, test } from "./fixtures";
import { admin, filesUnder, rowCount } from "./admin";

// The scheduled deletion job: protected by a secret, and it really removes expired PDFs, their
// rows and answers. Mock mode only; it makes its own rows with the secret key.

const SECRET = "e2e-cron-secret-0123456789";

async function seed(userId: string, days: number) {
  const sb = admin();
  const review = await sb.from("reviews").insert({ user_id: userId, title: "Old review", checklist: { id: "c", name: "C", description: "", items: [{ id: "q1", question: "A question?" }] } }).select("id").single();
  const reviewId = review.data!.id as string;
  const documentId = crypto.randomUUID();
  const path = `${userId}/${reviewId}/${documentId}.pdf`;
  await sb.storage.from("pdfs").upload(path, new Blob(["%PDF-1.4 old"], { type: "application/pdf" }));
  await sb.from("documents").insert({ id: documentId, review_id: reviewId, user_id: userId, file_name: "old.pdf", storage_path: path, page_count: 1, size_bytes: 12, pages: ["old text"], expires_at: new Date(Date.now() + days * 86_400_000).toISOString() });
  await sb.from("answers").insert({ document_id: documentId, user_id: userId, item_id: "q1", status: "not_found" });
  return { reviewId, documentId };
}

test("the retention job refuses a missing or wrong secret and deletes nothing", async ({ page, request }) => {
  const user = await signIn(page);
  await seed(user.id, -1);
  for (const headers of [{} as Record<string, string>, { authorization: "Bearer wrong" }, { authorization: SECRET }]) {
    const res = await request.get("/api/cron/retention", { headers });
    expect(res.status()).toBe(401);
  }
  expect(await rowCount("documents", "user_id", user.id)).toBe(1);
  expect(await filesUnder(user.id)).toBe(1);
});

test("the retention job removes expired PDFs, their rows and answers, and keeps the rest", async ({ page, request }) => {
  const user = await signIn(page);
  const old = await seed(user.id, -1); // expired yesterday
  const fresh = await seed(user.id, 20); // still has 20 days
  expect(await rowCount("documents", "user_id", user.id)).toBe(2);

  const res = await request.get("/api/cron/retention", { headers: { authorization: `Bearer ${SECRET}` } });
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(body.deletedDocuments).toBeGreaterThanOrEqual(1);

  expect(await rowCount("documents", "id", old.documentId)).toBe(0);
  expect(await rowCount("answers", "document_id", old.documentId)).toBe(0);
  expect(await rowCount("documents", "id", fresh.documentId)).toBe(1);
  expect(await rowCount("answers", "document_id", fresh.documentId)).toBe(1);
  expect(await filesUnder(user.id)).toBe(1); // only the fresh file is left
});
