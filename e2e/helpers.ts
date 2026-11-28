import { expect, type Page } from "@playwright/test";

// "Try a contract" shows the saved results of a real Claude run instantly. Most tests
// need the app's own pipeline (the mock model, which is deterministic and includes a
// thrown-out answer), so they click "Run it live" as well.
export async function tryContractLive(page: Page) {
  await page.getByRole("button", { name: "Try a contract" }).first().click();
  await page.getByRole("button", { name: "Run it live" }).click();
  await expect(page.locator("[data-saved]")).toHaveCount(0);
}
