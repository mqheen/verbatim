import { readFileSync } from "node:fs";
import { rowCount } from "./admin";
import { expect, signIn, test } from "./fixtures";
import { CHECKLIST, events, makePdf } from "./pdf";

// The limits that protect the owner's money, in mock mode: the per-user daily limit under
// concurrency, the page, size and scan checks, and that refusals cost nothing.

const sample = () => readFileSync("samples/sample-services-agreement.pdf");
const upload = (page: import("@playwright/test").Page, file: Buffer, name = "doc.pdf") =>
  page.request.post("/api/review", { multipart: { file: { name, mimeType: "application/pdf", buffer: file }, checklist: CHECKLIST } });

test("twelve simultaneous reviews against a limit of ten: exactly ten run, two are refused, and Usage shows it", async ({ page }) => {
  await signIn(page);
  const results = await Promise.all(Array.from({ length: 12 }, (_, i) => upload(page, sample(), `doc-${i}.pdf`)));
  const outcomes = await Promise.all(results.map(async (r) => events(await r.text())));
  const done = outcomes.filter((e) => e.some((x) => x.type === "done")).length;
  const refused = outcomes.filter((e) => e.some((x) => x.type === "error" && /You have used your 10 documents for today\. It resets at 00:00 UTC \(in .+\)\./.test(x.error ?? ""))).length;
  expect(done).toBe(10);
  expect(refused).toBe(2);

  await page.goto("/usage");
  await expect(page.locator("[data-usage-today]:visible")).toHaveText(/10\s*of 10/);
  // The dev server can keep a hidden copy of the page in the DOM, so look at the visible one.
  await expect(page.getByText("You have used all of today's allowance.").locator("visible=true")).toBeVisible();
});

test("a refused upload in the page says which limit was hit and when it resets", async ({ page }) => {
  await signIn(page);
  await Promise.all(Array.from({ length: 10 }, (_, i) => upload(page, sample(), `fill-${i}.pdf`)));
  await page.goto("/");
  await page.locator('input[accept="application/pdf"]').setInputFiles([{ name: "eleventh.pdf", mimeType: "application/pdf", buffer: sample() }]);
  await page.getByRole("button", { name: /^Review 1 document/ }).click();
  await expect(page.getByText(/You have used your 10 documents for today\. It resets at 00:00 UTC/).first()).toBeVisible({ timeout: 30_000 });
});

test("too many pages, a scan, and an oversized file are refused with a clear message, and cost nothing", async ({ page }) => {
  const user = await signIn(page);

  const long = events(await (await upload(page, makePdf(Array.from({ length: 61 }, (_, i) => `Page ${i + 1} has some text on it`)), "long.pdf")).text());
  expect(long.find((e) => e.type === "error")?.error).toMatch(/That document has 61 pages\. The limit is 60 pages\./);

  const scan = events(await (await upload(page, makePdf([null, null]), "scan.pdf")).text());
  expect(scan.find((e) => e.type === "error")?.error).toMatch(/looks like a scan/);

  const broken = events(await (await upload(page, Buffer.from("this is not a pdf"), "broken.pdf")).text());
  expect(broken.find((e) => e.type === "error")?.error).toMatch(/Could not read "broken\.pdf" as a PDF\./);

  const big = await upload(page, Buffer.concat([sample(), Buffer.alloc(21 * 1024 * 1024)]), "big.pdf");
  expect(big.status()).toBe(400);
  expect((await big.json()).error).toMatch(/That file is 21 MB\. The limit is 20 MB\./);

  // nothing reached the model, so nothing was counted against the day. Limit refusals are not saved
  // as documents. The unreadable file was: it is kept in the review as a failed document, to retry.
  expect(await rowCount("usage", "user_id", user.id)).toBe(0);
  expect(await rowCount("documents", "user_id", user.id)).toBe(1);
  expect(await rowCount("documents", "status", "error")).toBeGreaterThanOrEqual(1);

  const ok = events(await (await upload(page, makePdf(["The Customer shall pay all fees within thirty days of the invoice date."]), "ok.pdf")).text());
  expect(ok.some((e) => e.type === "done")).toBe(true);
  expect(await rowCount("usage", "user_id", user.id)).toBe(1);
});
