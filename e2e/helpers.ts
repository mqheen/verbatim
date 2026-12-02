import { expect, type Page } from "@playwright/test";
import { signIn } from "./fixtures";

// "Try a contract" shows the saved results of a real Claude run instantly. Most tests
// need the app's own pipeline (the mock model, which is deterministic and includes a
// thrown-out answer), so they click "Run it live" as well. Running anything live needs an
// account, so this signs in first (a throwaway user, removed after the test) and reloads the
// page so it notices.
export async function tryContractLive(page: Page) {
  await signIn(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Try a contract" }).first().click();
  await page.getByRole("button", { name: "Run it live" }).click();
  await expect(page.locator("[data-saved]")).toHaveCount(0);
}
