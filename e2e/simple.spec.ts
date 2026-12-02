import { expect, signIn, test } from "./fixtures";
import { tryContractLive } from "./helpers";
import { readFileSync } from "node:fs";

// The default screen after a review is small, and the question box works end to
// end. Mock mode only.

const pdf = () => readFileSync("samples/sample-services-agreement.pdf");

test("after a review the default screen has only a handful of controls", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try a contract" }).first().click(); // the saved results, as a visitor first sees them
  await expect(page.locator("[data-cell-status=found]").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("complementary", { name: "Document viewer" }).locator("[data-hl-item]").first()).toBeVisible({ timeout: 20_000 });

  // Things that are tucked away until asked for.
  for (const name of [/^Loupe/, /Side notes/, "Table", /Matrix/, /Compare/, "Replay the quote check", "Commands"]) {
    await expect(page.getByRole("button", { name }).or(page.getByRole("tab", { name }))).toHaveCount(0);
  }
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await expect(page.getByRole("slider")).toHaveCount(0); // no page map
  await expect(page.getByText("Extract", { exact: true })).toHaveCount(0); // no timings strip
  await expect(page.locator("[data-quiet-line]")).toContainText(/^Saved from a real Claude run on \d{1,2} \w{3} \d{4} · \$\d/);
  // The readout is only on the selected answer.
  await expect(page.getByText(/Exact match · /)).toHaveCount(1);

  // Visible controls other than the answer rows and the numbered markers on the page.
  const total = await page.evaluate(
    () => [...document.querySelectorAll("main button, main input, main select, main [role=tab], main a")].filter((e) => e.getClientRects().length > 0 && !e.hasAttribute("data-ledger-row") && !e.hasAttribute("data-marker")).length,
  );
  expect(total).toBeLessThanOrEqual(11); // counts (3), ask (2), export, more, previous, next, run it live, setup rail
});

test("the More menu brings the hidden parts back", async ({ page }) => {
  await page.goto("/");
  await tryContractLive(page);
  await expect(page.locator("[data-cell-status=found]").first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Timings and cost" }).click();
  await expect(page.getByText("Extract", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Search answers" }).click();
  await expect(page.getByRole("searchbox")).toBeVisible();
});

test("the new question box works: typing and Enter, then typing and clicking Ask", async ({ page }) => {
  await page.goto("/");
  await tryContractLive(page);
  await expect(page.locator("[data-cell-status=found]").first()).toBeVisible({ timeout: 30_000 });
  const rows = page.locator("[data-ledger-row]");
  const before = await rows.count();
  const box = page.getByRole("textbox", { name: "Ask a new question" });

  await box.fill("Is there a confidentiality clause?");
  await box.press("Enter");
  await expect(rows).toHaveCount(before + 1, { timeout: 30_000 });
  await expect(page.getByText("Is there a confidentiality clause?").first()).toBeVisible();
  await expect(box).toHaveValue(""); // cleared once answered

  await box.fill("Is there a warranty?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(rows).toHaveCount(before + 2, { timeout: 30_000 });
  // every row, including the new ones, has an answer state
  for (const status of await rows.evaluateAll((els) => els.map((e) => e.getAttribute("data-cell-status")))) expect(["found", "not_found", "unsupported"]).toContain(status);
});

test("free text typed into the command palette can be asked as a new question", async ({ page }) => {
  await page.goto("/");
  await tryContractLive(page);
  await expect(page.locator("[data-cell-status=found]").first()).toBeVisible({ timeout: 30_000 });
  const rows = page.locator("[data-ledger-row]");
  const before = await rows.count();

  await page.keyboard.press("Control+k");
  await page.keyboard.type("Does either side get a refund after cancelling?");
  await expect(page.getByRole("option", { name: /Ask this as a new question/ })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(rows).toHaveCount(before + 1, { timeout: 30_000 });
  await expect(page.getByText("Does either side get a refund after cancelling?").first()).toBeVisible();
});

test("comparing views appear only with two documents", async ({ page }) => {
  await signIn(page);
  await page.goto("/");
  await page.locator('input[accept="application/pdf"]').setInputFiles(["one.pdf", "two.pdf"].map((name) => ({ name, mimeType: "application/pdf", buffer: pdf() })));
  await page.getByRole("button", { name: /^Review 2 documents/ }).click();
  await expect(page.getByText("2 reviewed").first()).toBeVisible({ timeout: 40_000 });
  for (const name of [/Ledger/, /Table/, /Matrix/, /Compare/]) await expect(page.getByRole("tab", { name })).toBeVisible();
});

test("Try a contract shows saved results from a real run at once, and Run it live (signed in) runs the pipeline", async ({ page }) => {
  const calls: string[] = [];
  await page.route("**/api/review", async (route) => {
    calls.push(route.request().url());
    await route.continue();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Try a contract" }).first().click();
  await expect(page.locator("[data-cell-status=found]").first()).toBeVisible({ timeout: 5_000 });
  await expect(page.locator("[data-saved]")).toContainText("Saved from a real Claude run on");
  expect(calls).toHaveLength(0); // nothing was run, so nothing was spent
  // signed out there is no button, only a note
  await expect(page.getByRole("button", { name: "Run it live" })).toHaveCount(0);
  await expect(page.locator("[data-sign-in-to-run]")).toContainText("Sign in to run it live");

  await signIn(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Try a contract" }).first().click();
  await page.getByRole("button", { name: "Run it live" }).click();
  await expect(page.locator("[data-quiet-line]")).toContainText(/^Mock run · /, { timeout: 30_000 });
  await expect(page.locator("[data-saved]")).toHaveCount(0);
  expect(calls).toHaveLength(1);

  // and the privacy sample works the same way (shown as saved results, with no request)
  await page.goto("/");
  await page.getByRole("button", { name: "Try a privacy policy" }).first().click();
  await expect(page.locator("[data-saved]")).toContainText("Saved from a real Claude run on", { timeout: 5_000 });
});

test("the landing excerpt shows the matched passage as a paragraph, with the highlight on the right words", async ({ page }) => {
  await page.goto("/");
  const excerpt = page.locator("#live-title").locator("xpath=ancestor::section").locator("pre");
  await expect(excerpt.locator("mark")).toHaveText("written notice of non-renewal at least ninety (90) days before the end of the then-current term");
  const text = (await excerpt.textContent()) ?? "";
  expect(text).not.toMatch(/\n|\s{2}/);
  await page.getByRole("button", { name: "Different capitals" }).click();
  await expect(excerpt.locator("mark")).toHaveText("Neither party may assign this Agreement without the prior written consent of the other party");
});
