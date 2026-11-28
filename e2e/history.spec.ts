import { readFileSync } from "node:fs";
import { filesUnder, rowCount } from "./admin";
import { expect, signIn, test } from "./fixtures";

// Saved reviews, in mock mode, with a throwaway signed-in user (see fixtures.ts).

const pdf = () => readFileSync("samples/sample-services-agreement.pdf");

async function reviewOnePdf(page: import("@playwright/test").Page, name = "lease-a.pdf") {
  await page.goto("/");
  await page.locator('input[accept="application/pdf"]').setInputFiles([{ name, mimeType: "application/pdf", buffer: pdf() }]);
  await page.getByRole("button", { name: /^Review 1 document/ }).click();
  await expect(page.locator("[data-cell-status=found]").first()).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText("1 reviewed").first()).toBeVisible({ timeout: 40_000 });
}

async function openHistory(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: /Account menu/ }).click();
  await page.getByRole("link", { name: "History" }).click();
  await expect(page.getByRole("heading", { name: "History", level: 1 })).toBeVisible();
}

test("a signed-in review is saved, listed in History, and reopens with its PDF", async ({ page }) => {
  const user = await signIn(page);
  await reviewOnePdf(page);
  expect(await rowCount("reviews", "user_id", user.id)).toBe(1);
  expect(await rowCount("answers", "user_id", user.id)).toBeGreaterThan(0);
  expect(await filesUnder(user.id)).toBe(1);

  await openHistory(page);
  const row = page.getByRole("link", { name: "lease-a.pdf" });
  await expect(row).toBeVisible();
  await expect(page.getByText(/1 document · /).or(page.getByText(/1 document$/)).first()).toBeVisible();
  await expect(page.getByText(/\d+ verified · \d+ not in document · \d+ thrown out/)).toBeVisible();
  await row.click();

  // the whole workspace is back, including the PDF with its highlights
  await expect(page.locator("[data-cell-status=found]:visible").first()).toBeVisible({ timeout: 20_000 });
  const viewer = page.getByRole("complementary", { name: "Document viewer" });
  await expect(viewer.locator("[data-hl-item]").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Saved in your history · kept until/)).toBeVisible();
  await expect(page.getByRole("link", { name: "History" }).first()).toBeVisible();
});

test("asking a new question on a saved review saves the new answer", async ({ page }) => {
  const user = await signIn(page);
  await reviewOnePdf(page);
  await openHistory(page);
  await page.getByRole("link", { name: "lease-a.pdf" }).click();
  await expect(page.locator("[data-cell-status]").first()).toBeVisible({ timeout: 20_000 });
  const rows = page.locator("[data-ledger-row]:visible");
  const before = await rows.count();
  const box = page.getByRole("textbox", { name: "Ask a new question" });
  await box.fill("Is there a confidentiality clause?");
  await box.press("Enter");
  await expect(rows).toHaveCount(before + 1, { timeout: 40_000 });
  expect(await rowCount("answers", "user_id", user.id)).toBeGreaterThan(before);

  // it is still there after a reload, and the review's checklist grew
  await page.reload();
  await expect(rows).toHaveCount(before + 1, { timeout: 20_000 });
  await expect(page.getByText("Is there a confidentiality clause?").first()).toBeVisible();
});

test("a review can be renamed and deleted, and deleting removes the rows and the file", async ({ page }) => {
  const user = await signIn(page);
  await reviewOnePdf(page);
  await openHistory(page);
  await page.getByRole("button", { name: "Rename lease-a.pdf" }).click();
  await page.getByRole("textbox", { name: "Review title" }).fill("Office lease");
  await page.getByRole("button", { name: "Save the new title" }).click();
  await expect(page.getByRole("link", { name: "Office lease" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: "Office lease" })).toBeVisible();

  await page.getByRole("button", { name: "Delete Office lease" }).click();
  await expect(page.getByText("Delete this review and its PDFs for good?")).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("No saved reviews")).toBeVisible();
  expect(await rowCount("reviews", "user_id", user.id)).toBe(0);
  expect(await rowCount("documents", "user_id", user.id)).toBe(0);
  expect(await rowCount("answers", "user_id", user.id)).toBe(0);
  expect(await filesUnder(user.id)).toBe(0);
});

test("someone else's review looks like one that does not exist", async ({ page, browser }) => {
  await signIn(page);
  await reviewOnePdf(page);
  await openHistory(page);
  await page.getByRole("link", { name: "lease-a.pdf" }).click();
  await page.waitForURL(/\/history\/[0-9a-f-]{36}$/);
  const url = page.url();

  const other = await browser.newContext({ baseURL: new URL(url).origin });
  const op = await other.newPage();
  await signIn(op);
  await op.goto(url);
  await expect(op.getByText("That page doesn't exist")).toBeVisible();
  await op.request.delete("/auth/test-login");
  await other.close();
});

test("signed out, History asks you to sign in", async ({ page }) => {
  await page.goto("/history");
  await expect(page.getByText("Sign in to see your history")).toBeVisible();
});
