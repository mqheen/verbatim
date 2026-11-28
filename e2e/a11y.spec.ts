import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Automated accessibility checks (axe) on the landing page and the results view, in
// both themes. Serious and critical problems fail the test. Automated checks find
// roughly a third of real problems, so the keyboard flows are tested separately.

async function serious(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return r.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
}

for (const scheme of ["light", "dark"] as const) {
  test(`no serious accessibility problems on the landing page (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await serious(page)).toEqual([]);
  });

  test(`no serious accessibility problems on the results view (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/");
    await page.getByRole("button", { name: "Try a contract" }).first().click();
    const viewer = page.getByRole("complementary", { name: "Document viewer" });
    await expect(viewer.locator("[data-hl-item]").first()).toBeVisible({ timeout: 20_000 });
    await page.getByText(/Saved from a real Claude run/).first().waitFor();
    // let the toast and the page animations settle
    await page.waitForTimeout(1200);
    expect(await serious(page)).toEqual([]);
  });
}

test("no serious accessibility problems on the content pages", async ({ page }) => {
  for (const path of ["/how-it-works", "/eval"]) {
    await page.goto(path);
    expect(await serious(page), path).toEqual([]);
  }
});
