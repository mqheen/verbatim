import { expect, signIn, test } from "./fixtures";
import { tryContractLive } from "./helpers";

// The main flow in mock mode: sample, review, open a cell, see the highlight,
// step with Next, export CSV. Nothing here calls Claude.

test("review a sample contract and check an answer in the PDF", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("quote");
  await tryContractLive(page);

  // results arrive: verified, not-in-document and thrown-out cells all exist
  const found = page.locator("[data-cell-status=found]");
  await expect(found.first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("[data-cell-status=unsupported]").first()).toBeVisible();
  await expect(page.locator("[data-cell-status=not_found]").first()).toBeVisible();

  // open a verified cell: the viewer shows its quote highlighted on the page
  await found.first().click();
  const viewer = page.getByRole("complementary", { name: "Document viewer" });
  await expect(viewer.locator("[data-hl-item]").first()).toBeVisible({ timeout: 20_000 });
  const before = await viewer.getByText(/^\d+ of \d+$/).textContent();

  // step with Next: the position changes and a highlight is still drawn
  await viewer.getByRole("button", { name: /^Next/ }).click();
  await expect(viewer.getByText(/^\d+ of \d+$/)).not.toHaveText(before!);
  await expect(viewer.locator("[data-hl-item]").first()).toBeVisible();

  // a thrown-out quote is listed, crossed out, in the viewer
  await page.locator("[data-cell-status=unsupported]").first().click();
  await expect(viewer.getByText("Searched the whole document. This text isn't in it.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();

  // export CSV
  await page.getByRole("button", { name: "Export results" }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /CSV/ }).click()]);
  expect(download.suggestedFilename()).toBe("verbatim-results.csv");

  expect(errors).toEqual([]);
});

test("a thrown-out answer never shows its explanation", async ({ page }) => {
  await page.goto("/");
  await tryContractLive(page);
  const thrown = page.locator("[data-cell-status=unsupported]").first();
  await expect(thrown).toBeVisible({ timeout: 30_000 });
  await expect(thrown).toContainText("its quote is not in the document");
  await expect(thrown).not.toContainText("invented answer");
});

test("keyboard only: reach a result, open it, step, and close", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try a contract" }).first().focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Run it live" }).focus(); // saved results appear at once; run the real pipeline from the keyboard
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-cell-status=found]").first()).toBeVisible({ timeout: 30_000 });

  // tab until a result cell has focus
  let reached = false;
  for (let i = 0; i < 120 && !reached; i++) {
    await page.keyboard.press("Tab");
    reached = await page.evaluate(() => document.activeElement?.hasAttribute("data-cell-status") ?? false);
  }
  expect(reached).toBe(true);
  await page.keyboard.press("Enter");
  const viewer = page.getByRole("complementary", { name: "Document viewer" });
  await expect(viewer).toBeVisible();

  // Next is reachable by keyboard and works
  await viewer.getByRole("button", { name: /^Next/ }).focus();
  const before = await viewer.getByText(/^\d+ of \d+$/).textContent();
  await page.keyboard.press("Enter");
  await expect(viewer.getByText(/^\d+ of \d+$/)).not.toHaveText(before!);

  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
});

test("the content pages load, and the eval page shows its empty state or real results", async ({ page }) => {
  await page.goto("/how-it-works");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("A model reads");
  await page.goto("/eval");
  await expect(page.getByText(/No evaluation has been committed yet|Contracts evaluated/).first()).toBeVisible();
});

test("a running document can be cancelled and run again, and the Cancel button is on screen", async ({ page }) => {
  await signIn(page);
  await page.goto("/");
  const pdf = (await import("node:fs")).readFileSync("samples/sample-services-agreement.pdf");
  await page.locator('input[accept="application/pdf"]').setInputFiles(["one.pdf", "two.pdf", "three.pdf"].map((name) => ({ name, mimeType: "application/pdf", buffer: pdf })));
  await page.getByRole("button", { name: /^Review 3 documents/ }).click();
  const cancel = page.getByRole("button", { name: "Cancel" }).last();
  await expect(cancel).toBeInViewport({ timeout: 15_000 }); // not pushed off to the right of a wide table
  await cancel.click();
  await expect(page.getByText("Cancelled").first()).toBeVisible();
  await page.getByRole("button", { name: "Run again" }).first().click();
  await expect(page.locator("[data-cell-status=found]").first()).toBeVisible({ timeout: 30_000 });
});

test("the accuracy page shows the before and after of the prompt change, with the numbers from the two summary files", async ({ page }) => {
  await page.goto("/eval");
  const compare = page.locator("[data-eval-compare]");
  await expect(compare.getByRole("heading", { name: "Before and after the prompt change" })).toBeVisible();
  const f1 = compare.getByRole("row", { name: /^F1/ });
  await expect(f1).toContainText("90.0%");
  await expect(f1).toContainText("89.0%");
  await expect(compare.getByRole("row", { name: /^Answers thrown out/ })).toContainText("0");
  await expect(compare.getByRole("row", { name: /^Answers thrown out/ })).toContainText("3");
});

