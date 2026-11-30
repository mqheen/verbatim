import { admin } from "./admin";
import { expect, signIn, test } from "./fixtures";

// The owner dashboard shows numbers only to an admin. Everyone else gets the same page as for an
// address that does not exist, with none of the numbers.

const NOT_FOUND = "That page doesn't exist";

test("signed out, /admin looks like a page that does not exist", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByText(NOT_FOUND)).toBeVisible();
  await expect(page.getByText("Owner dashboard")).toHaveCount(0);
  await expect(page.getByText("Total cost")).toHaveCount(0);
});

test("a signed-in user who is not an admin gets nothing", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin");
  await expect(page.getByText(NOT_FOUND)).toBeVisible();
  await expect(page.getByText("Owner dashboard")).toHaveCount(0);
  await expect(page.getByText("Total cost")).toHaveCount(0);
  await expect(page.locator("[data-admin-totals]")).toHaveCount(0);
});

test("an admin sees the totals and the chart, as aggregates", async ({ page }) => {
  const user = await signIn(page);
  const { error } = await admin().from("profiles").update({ is_admin: true }).eq("id", user.id);
  expect(error).toBeNull();
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Owner dashboard" })).toBeVisible();
  const totals = page.locator("[data-admin-totals]");
  // In dev mode the page can exist twice for a moment while it streams in. It must settle to one.
  await expect(totals).toHaveCount(1);
  for (const label of ["Users", "Reviews", "Documents", "Model calls", "Total cost", "Cost per document"]) {
    await expect(totals.getByText(label, { exact: true })).toBeVisible();
  }
  await expect(page.getByRole("img", { name: /Model calls per day over the last 30 days/ })).toBeVisible();
  // Aggregates only: the page never carries an email or a document name.
  expect(await page.content()).not.toContain(user.email);
  await expect(page.getByText(NOT_FOUND)).toHaveCount(0);
});
