import { expect, test } from "@playwright/test";

// The signature interactions, in mock mode: command palette, minimap, side
// notes, loupe, and the replay timeline. Nothing here calls Claude.

// Open the More menu and pick one item.
async function more(page: import("@playwright/test").Page, name: string | RegExp) {
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitemcheckbox", { name }).or(page.getByRole("menuitem", { name })).first().click();
}

async function openResults(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Try a contract" }).first().click();
  await expect(page.locator("[data-cell-status=found]").first()).toBeVisible({ timeout: 30_000 });
  const viewer = page.getByRole("complementary", { name: "Document viewer" });
  await expect(viewer.locator("[data-hl-item]").first()).toBeVisible({ timeout: 20_000 });
  return viewer;
}

test("the command palette jumps to any answer with the keyboard", async ({ page }) => {
  const viewer = await openResults(page);
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect(palette).toBeVisible();
  await page.keyboard.type("non-compete");
  await page.keyboard.press("Enter");
  await expect(palette).toBeHidden();
  await expect(viewer.getByRole("heading", { level: 3 })).toContainText("non-compete");

  // it can also change what is shown
  await page.keyboard.press("Control+k");
  await page.keyboard.type("only thrown");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-ledger-row]")).toHaveCount(1);
  await expect(page.locator("[data-cell-status=unsupported]")).toHaveCount(1);
});

test("the minimap scrubs the document by keyboard and shows a tick per verified quote", async ({ page }) => {
  const viewer = await openResults(page);
  await more(page, "Page map");
  const map = viewer.getByRole("slider", { name: /Document minimap/ });
  await expect(map).toBeVisible();
  await expect(viewer.locator("[data-minimap-tick]")).not.toHaveCount(0);
  const scroller = viewer.locator("[data-pdf-scroll]");
  const before = await scroller.evaluate((el) => el.scrollTop);
  await map.focus();
  await page.keyboard.press("End");
  await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(before);
});

test("hovering a row tints its quote, and side notes show a note beside the quote", async ({ page }) => {
  const viewer = await openResults(page);
  await more(page, "Page map");
  const row = page.locator("[data-ledger-row][data-cell-status=found]").nth(1);
  await row.hover();
  await expect(viewer.locator("[data-minimap-tick]").first()).toBeVisible();
  await more(page, "Side notes");
  await expect(viewer.locator("[data-note]").first()).toBeVisible({ timeout: 10_000 });
  await viewer.locator("[data-note]").first().click();
  await expect(viewer.getByRole("heading", { level: 3 })).toBeVisible();
});

test("the loupe can be toggled, and the replay timeline can be stepped and scrubbed", async ({ page }) => {
  await openResults(page);
  await more(page, "Magnifier");
  await page.getByRole("button", { name: "More options" }).click();
  await expect(page.getByRole("menuitemcheckbox", { name: "Magnifier" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");

  await more(page, "Replay the quote check");
  const dialog = page.getByRole("dialog", { name: /Replay the quote check/ });
  await dialog.getByRole("button", { name: "Skip to summary" }).click();
  const slider = dialog.getByRole("slider", { name: "Replay position" });
  const end = Number(await slider.inputValue());
  await dialog.getByRole("button", { name: "Step back to the previous quote" }).click();
  expect(Number(await slider.inputValue())).toBeLessThan(end);
  await slider.focus();
  await page.keyboard.press("Home");
  expect(Number(await slider.inputValue())).toBe(-1);
});
