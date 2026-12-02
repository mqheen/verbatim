import { expect, signIn, test } from "./fixtures";
import { tryContractLive } from "./helpers";
import { readFileSync } from "node:fs";

// Phase 3 features, in mock mode: ask one more question, compare, copy as
// citation, session restore, and a review done with the keyboard alone.

const pdf = () => readFileSync("samples/sample-services-agreement.pdf");
const files = (names: string[]) => names.map((name) => ({ name, mimeType: "application/pdf", buffer: pdf() }));

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test("ask one more question: only the new question runs, on every document, and merges into the ledger", async ({ page }) => {
  await signIn(page);
  await page.goto("/");
  await page.locator('input[accept="application/pdf"]').setInputFiles(files(["one.pdf", "two.pdf"]));
  await page.getByRole("button", { name: /^Review 2 documents/ }).click();
  await expect(page.locator("[data-cell-status=found]").first()).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText("2 reviewed").first()).toBeVisible({ timeout: 40_000 });

  const requests: string[] = [];
  await page.route("**/api/review", async (route) => {
    requests.push(route.request().postDataBuffer()?.toString("latin1") ?? "");
    await route.continue();
  });
  const before = await page.locator("[data-ledger-row]").count();
  await page.getByLabel("Ask a new question").fill("Is there a confidentiality clause?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.locator("[data-ledger-row]")).toHaveCount(before + 1, { timeout: 40_000 });
  expect(requests.length).toBe(2); // one request per document, not a full rerun of 13 questions
  for (const body of requests) {
    expect(body).toContain("Is there a confidentiality clause?");
    expect(body).not.toContain("Which state");
  }
});

test("compare shows the same questions side by side and a citation can be copied", async ({ page }) => {
  await signIn(page);
  await page.goto("/");
  await page.locator('input[accept="application/pdf"]').setInputFiles(files(["one.pdf", "two.pdf"]));
  await page.getByRole("button", { name: /^Review 2 documents/ }).click();
  await expect(page.getByText("2 reviewed").first()).toBeVisible({ timeout: 40_000 });
  await page.getByRole("tab", { name: /Compare/ }).click();
  await expect(page.getByRole("columnheader", { name: "one.pdf" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "two.pdf" })).toBeVisible();
  await expect(page.getByText("Same text").first()).toBeVisible();

  await page.getByRole("button", { name: /^Copy citation for one\.pdf, question/ }).first().click();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toMatch(/^one\.pdf, p\. \d+: ".+"$/);
});

test("copy as citation from the More menu and the c key", async ({ page }) => {
  await page.goto("/");
  await tryContractLive(page);
  await expect(page.getByRole("complementary", { name: "Document viewer" }).locator("[data-hl-item]").first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitem", { name: "Copy a citation for this answer" }).click();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toMatch(/^sample-services-agreement\.pdf, p\. \d+: "Thereafter/);
  await page.evaluate(() => navigator.clipboard.writeText(""));
  await page.locator("body").click({ position: { x: 5, y: 300 } });
  await page.keyboard.press("c");
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/^sample-services-agreement\.pdf, p\. \d+: "/);
});

test("the last session survives a reload, and Clear session removes it", async ({ page }) => {
  // Signed out, the session in this browser is a saved sample (running anything live needs an account).
  await page.goto("/");
  await page.getByRole("button", { name: "Try a contract" }).first().click();
  await expect(page.locator("[data-cell-status=found]").first()).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => {
    await page.getByRole("button", { name: "More options" }).click();
    const there = await page.getByRole("menuitem", { name: "Clear the saved session" }).isVisible();
    await page.keyboard.press("Escape");
    return there;
  }, { timeout: 15_000 }).toBe(true); // saved

  await page.reload();
  await expect(page.locator("[data-cell-status=found]").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Restored your last session")).toBeVisible();
  // the PDF was small enough to keep, so the viewer still renders pages
  const viewer = page.getByRole("complementary", { name: "Document viewer" });
  await expect(viewer.locator("[data-hl-item]").first()).toBeVisible({ timeout: 20_000 });

  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitem", { name: "Clear the saved session" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("quote");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("quote");
  await expect(page.locator("[data-cell-status]")).toHaveCount(0);
});

test("a whole review with the keyboard alone: run, step, filter, ask, cite, close", async ({ page }) => {
  await signIn(page); // running it live needs an account
  await page.goto("/");
  await page.getByRole("button", { name: "Try a contract" }).first().focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Run it live" }).focus(); // saved results appear at once; run the real pipeline from the keyboard
  await page.keyboard.press("Enter");
  const viewer = page.getByRole("complementary", { name: "Document viewer" });
  await expect(viewer.getByRole("heading", { level: 3 })).toBeVisible({ timeout: 30_000 });

  const title = async () => (await viewer.getByRole("heading", { level: 3 }).textContent()) ?? "";
  const first = await title();
  await page.locator("body").click({ position: { x: 5, y: 300 } }); // leave focus on the page, not a control
  await page.keyboard.press("j");
  await expect.poll(title).not.toBe(first);
  await page.keyboard.press("k");
  await expect.poll(title).toBe(first);

  await page.keyboard.press("3");
  await expect(page.locator("[data-ledger-row]")).toHaveCount(1);
  await page.keyboard.press("3");
  await expect(page.locator("[data-ledger-row]")).not.toHaveCount(1);

  await page.keyboard.press("c");
  await expect(page.getByText("Citation copied").first()).toBeVisible();

  await page.keyboard.press("a");
  await expect(page.getByLabel("Ask a new question")).toBeFocused();
  await page.keyboard.type("Is there a warranty?");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Question answered")).toBeVisible({ timeout: 30_000 });

  await page.keyboard.press("Control+k");
  await page.keyboard.type("shortcuts");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toContainText("Next or previous answer");
});
