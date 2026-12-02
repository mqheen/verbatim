import { readFileSync } from "node:fs";
import { expect, signIn, test } from "./fixtures";

// The results screen after a live-site review: leaving it, filters, a checklist changed after the
// run, and the document panel. Mock model, a throwaway signed-in user (see fixtures.ts).
//
// In the dev server a hidden copy of the previous page can stay in the DOM, so every locator that
// must be on screen is narrowed to the visible one.

const pdf = () => readFileSync("samples/sample-services-agreement.pdf");
type P = import("@playwright/test").Page;

const rows = (page: P) => page.locator("[data-ledger-row]:visible");
const landing = (page: P) => page.locator("[data-landing]:visible");

async function upload(page: P) {
  await page.goto("/");
  await page.locator('input[accept="application/pdf"]').setInputFiles([{ name: "sample-services-agreement.pdf", mimeType: "application/pdf", buffer: pdf() }]);
  await page.getByRole("button", { name: /^Review 1 document/ }).click();
  await expect(rows(page)).toHaveCount(12, { timeout: 40_000 });
}

async function openSetup(page: P, wide: boolean) {
  if (wide) {
    const rail = page.getByRole("button", { name: "Show checklist and documents" });
    if (await rail.isVisible().catch(() => false)) await rail.click();
  } else {
    await page.getByRole("button", { name: /Checklist and documents/ }).click();
  }
}

async function pickOtherTemplate(page: P, wide: boolean) {
  await openSetup(page, wide);
  await page.getByRole("button", { name: "Templates" }).locator("visible=true").first().click();
  await page.getByRole("dialog", { name: "Choose a checklist" }).getByRole("button", { name: /ML research papers/ }).click();
}

// ---- 1. Getting back to the start -------------------------------------------------------

test("signed in: the logo and New review both go back to the start page, with no warning", async ({ page }) => {
  await signIn(page);
  await upload(page);
  await page.getByRole("link", { name: "Verbatim home" }).click();
  await expect(landing(page)).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Start a new review?" })).toHaveCount(0);
  await expect(rows(page)).toHaveCount(0);

  await upload(page);
  await page.locator("[data-new-review]:visible").click();
  await expect(landing(page)).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
});

test("signed out: starting over warns that the review is only kept in this browser, and Keep this review keeps it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try a contract" }).first().click();
  await page.getByRole("button", { name: "Run it live" }).click();
  await expect(page.locator("[data-saved]")).toHaveCount(0);
  await expect(rows(page)).toHaveCount(12);

  await page.locator("[data-new-review]:visible").click();
  const dialog = page.getByRole("dialog", { name: "Start a new review?" });
  await expect(dialog).toContainText("only kept in this browser");
  await dialog.getByRole("button", { name: "Keep this review" }).click();
  await expect(rows(page)).toHaveCount(12);

  await page.getByRole("link", { name: "Verbatim home" }).click();
  await expect(dialog).toContainText("only kept in this browser");
  await dialog.getByRole("button", { name: "Start a new review" }).click();
  await expect(landing(page)).toBeVisible();
  // The copy kept in this browser went too, so a reload does not bring the old review back.
  await page.reload();
  await expect(landing(page)).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
});

test("a saved sample result has nothing to lose, so starting over asks nothing", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try a contract" }).first().click();
  await expect(page.locator("[data-saved]").first()).toBeVisible();
  await page.locator("[data-new-review]:visible").click();
  await expect(landing(page)).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Start a new review?" })).toHaveCount(0);
});

test("on a phone the New review button is on screen", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await upload(page);
  const box = await page.locator("[data-new-review]:visible").boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  await page.locator("[data-new-review]:visible").click();
  await expect(landing(page)).toBeVisible();
});

// ---- 2. The filter ------------------------------------------------------------------------

test("a filter is visibly on, says how many answers it shows, and Show all clears it", async ({ page }) => {
  await signIn(page);
  await upload(page);
  await expect(page.locator("[data-filter-status]")).toHaveCount(0);

  await page.getByRole("button", { name: /^Thrown out/ }).locator("visible=true").click();
  const status = page.locator("[data-filter-status]:visible");
  await expect(status).toContainText("Showing 1 of 12 answers");
  await expect(status).toContainText("Thrown out only");
  await expect(page.getByRole("button", { name: /^Thrown out/ }).locator("visible=true")).toHaveAttribute("aria-pressed", "true");
  await expect(rows(page)).toHaveCount(1);

  await status.getByRole("button", { name: "Show all" }).click();
  await expect(page.locator("[data-filter-status]")).toHaveCount(0);
  await expect(rows(page)).toHaveCount(12);
});

test("when nothing matches, the table says why and offers Show all answers", async ({ page }) => {
  await signIn(page);
  await upload(page);
  await page.keyboard.press("/");
  await page.locator("#search-answers").fill("zzzz no such words");
  const none = page.locator("[data-no-match]:visible");
  await expect(none).toContainText("No answers match the filter or the search.");
  await none.getByRole("button", { name: "Show all answers" }).click();
  await expect(rows(page)).toHaveCount(12);
  await expect(page.locator("[data-filter-status]")).toHaveCount(0);
});

test("a filter left from the last results does not carry into the next run", async ({ page }) => {
  await signIn(page);
  await upload(page);
  await page.getByRole("button", { name: /^Thrown out/ }).locator("visible=true").click();
  await expect(rows(page)).toHaveCount(1);
  await page.locator("[data-new-review]:visible").click();
  await upload(page); // waits for all 12 rows
  await expect(page.locator("[data-filter-status]")).toHaveCount(0);
});

// ---- 3. A checklist changed after the run ------------------------------------------------

for (const [w, h, label] of [[1440, 900, "1440"], [390, 844, "390"]] as const) {
  test(`no edits, no notices: the answers, the viewer and no stray messages (${label})`, async ({ page }) => {
    await signIn(page);
    await page.setViewportSize({ width: w, height: h });
    await upload(page);
    await expect(page.locator("[data-checklist-changed]")).toHaveCount(0);
    await expect(page.locator("[data-ask-pending]")).toHaveCount(0);
    await expect(page.getByText(/No answers match/)).toHaveCount(0);
    await expect(page.getByText(/You edited the checklist/)).toHaveCount(0);
    if (w >= 1024) await expect(page.getByLabel("Document viewer").locator("visible=true")).toBeVisible();
  });

  test(`switching the checklist after a run leaves the answers whole and tells the truth (${label})`, async ({ page }) => {
    await signIn(page);
    await page.setViewportSize({ width: w, height: h });
    await upload(page);
    await pickOtherTemplate(page, w >= 1024);

    // The answers are still for the 12 questions that were asked.
    await expect(rows(page)).toHaveCount(12);
    await expect(page.getByText(/No answers match/)).toHaveCount(0);
    await expect(page.locator("[data-checklist-changed]:visible")).toContainText("not the one these answers were made with");
    // The twelve new questions are offered as unanswered, in words that fit on screen.
    const ask = page.locator("[data-ask-pending]:visible");
    await expect(ask).toContainText("12 questions in the checklist have no answer yet");
    const fits = await ask.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { clipped: el.scrollWidth > el.clientWidth + 1, inside: r.left >= 0 && r.right <= window.innerWidth + 0.5 };
    });
    expect(fits).toEqual({ clipped: false, inside: true });
    // The document panel is not blank on a wide screen.
    if (w >= 1024) await expect(page.getByLabel("Document viewer").locator("visible=true")).toBeVisible();
  });
}

// ---- 4. The document panel ----------------------------------------------------------------

test("with no answer open, the document panel shows a hint and not an empty half", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await upload(page);
  await page.keyboard.press("Escape");
  const hint = page.getByLabel("Document preview").locator("visible=true");
  await expect(hint).toContainText("Click an answer to see its quote highlighted in the document.");
  await rows(page).first().click();
  await expect(page.getByLabel("Document viewer").locator("visible=true")).toBeVisible();
});

// ---- 5. The same screens after reopening from History -------------------------------------

for (const [w, h, label] of [[1440, 900, "1440"], [390, 844, "390"]] as const) {
  test(`reopened from History: all answers, no stray messages, a way back to the start (${label})`, async ({ page }) => {
    await signIn(page);
    await page.setViewportSize({ width: w, height: h });
    await upload(page);
    await page.goto("/history");
    await page.getByRole("link", { name: /sample-services-agreement/ }).first().click();
    await page.waitForURL(/history\//);
    await expect(rows(page)).toHaveCount(12, { timeout: 20_000 });
    await expect(page.getByText(/No answers match/)).toHaveCount(0);
    await expect(page.locator("[data-checklist-changed]")).toHaveCount(0);
    await expect(page.locator("[data-ask-pending]")).toHaveCount(0);
    if (w >= 1024) {
      const viewer = page.getByLabel("Document viewer").locator("visible=true");
      const hint = page.getByLabel("Document preview").locator("visible=true");
      await expect(viewer.or(hint)).toBeVisible();
    }
    await page.locator("[data-new-review]:visible").click();
    await page.waitForURL((u) => u.pathname === "/");
    await expect(landing(page)).toBeVisible();
  });
}
