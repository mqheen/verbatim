import { readFileSync } from "node:fs";
import { admin, rowCount } from "./admin";
import { expect, signIn, test } from "./fixtures";

// Saved checklists in the account, and sharing a review with a read-only link.

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

const pdf = () => readFileSync("samples/sample-services-agreement.pdf");

async function reviewOnePdf(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.locator('input[accept="application/pdf"]').setInputFiles([{ name: "lease-a.pdf", mimeType: "application/pdf", buffer: pdf() }]);
  await page.getByRole("button", { name: /^Review 1 document/ }).click();
  await expect(page.getByText("1 reviewed").first()).toBeVisible({ timeout: 40_000 });
}

async function makeLink(page: import("@playwright/test").Page, opts: { pdf?: boolean; owner?: boolean } = {}) {
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitem", { name: "Share this review" }).click();
  const dialog = page.getByRole("dialog", { name: "Share this review" });
  if (opts.pdf) await dialog.getByLabel(/Include the PDF itself/).check();
  if (opts.owner) await dialog.getByLabel(/Show my name/).check();
  await dialog.getByRole("button", { name: "Make a link and copy it" }).click();
  await expect(page.getByText(/Link made/).first()).toBeVisible();
  const url = await page.evaluate(() => navigator.clipboard.readText());
  expect(url).toMatch(/\/s\/[A-Za-z0-9_-]{43}$/);
  await page.keyboard.press("Escape");
  return url;
}

test("checklists saved while signed in live in the account and are there after a reload", async ({ page }) => {
  const user = await signIn(page);
  await page.goto("/");
  await page.getByPlaceholder("Add your own question").fill("Does the contract mention a warranty?");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("textbox", { name: /name/i }).fill("My contract list");
  await page.getByRole("button", { name: "Save", exact: true }).last().click();
  await expect(page.getByText(/is saved in your account/)).toBeVisible();
  expect(await rowCount("checklists", "user_id", user.id)).toBe(1);

  await page.reload();
  await page.getByRole("button", { name: "Templates" }).click();
  await expect(page.getByRole("button", { name: /^My contract list \d+ questions/ })).toBeVisible();
  await page.getByRole("button", { name: "Delete saved checklist My contract list" }).click();
  await expect.poll(() => rowCount("checklists", "user_id", user.id)).toBe(0);
});

test("a shared link shows the review to anyone, without the PDF or the owner's name, and revoking it removes it", async ({ page, browser }) => {
  const user = await signIn(page);
  await reviewOnePdf(page);
  const url = await makeLink(page);

  const visitor = await browser.newContext({ baseURL: new URL(url).origin });
  const v = await visitor.newPage();
  await v.goto(url);
  await expect(v.locator("[data-shared-review]:visible")).toHaveCount(1);
  await expect(v.getByRole("heading", { level: 1 })).toHaveText("lease-a.pdf");
  await expect(v.getByText("Verified").filter({ visible: true }).first()).toBeVisible();
  await expect(v.getByText(/Page \d/).filter({ visible: true }).first()).toBeVisible();
  await expect(v.getByText(/Exact match · \d+ words/).filter({ visible: true }).first()).toBeVisible();
  await expect(v.getByText(/This is not legal advice/).filter({ visible: true })).toHaveCount(1);
  await expect(v.getByRole("link", { name: "View the PDF" }).filter({ visible: true })).toHaveCount(0);
  await expect(v.getByText(/Shared by/).filter({ visible: true })).toHaveCount(0);
  const html = await v.content();
  expect(html).not.toContain(user.id); // no user id
  expect(html).not.toContain(".pdf\"") ; // no storage path
  // the signed-out visitor has no session and no way to the app's data from here
  expect((await v.request.get("/api/checklists")).status()).toBe(401);

  // revoke it, and the same address shows nothing
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitem", { name: "Share this review" }).click();
  await page.getByRole("dialog", { name: "Share this review" }).getByRole("button", { name: "Revoke" }).click();
  await expect(page.getByText("Link revoked")).toBeVisible();
  await v.goto(url);
  await expect(v.getByText("That page doesn't exist").filter({ visible: true })).toHaveCount(1);
  await visitor.close();
});

test("the PDF and the owner's name are shared only when the owner opts in", async ({ page, browser }) => {
  await signIn(page);
  await reviewOnePdf(page);
  const url = await makeLink(page, { pdf: true, owner: true });

  const visitor = await browser.newContext({ baseURL: new URL(url).origin });
  const v = await visitor.newPage();
  await v.goto(url);
  await expect(v.getByText(/Shared by Test Person/).filter({ visible: true })).toHaveCount(1);
  const link = v.getByRole("link", { name: "View the PDF" }).filter({ visible: true });
  await expect(link).toBeVisible();
  const res = await v.request.get(new URL((await link.getAttribute("href"))!, url).toString());
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/pdf");
  expect((await res.body()).subarray(0, 4).toString()).toBe("%PDF");
  await visitor.close();
});

test("a wrong, malformed or expired token shows nothing, and so does the PDF address", async ({ page, browser }) => {
  const user = await signIn(page);
  await reviewOnePdf(page);
  const url = await makeLink(page, { pdf: true });
  const token = url.split("/s/")[1];
  const origin = new URL(url).origin;

  const visitor = await browser.newContext({ baseURL: origin });
  const v = await visitor.newPage();
  for (const bad of ["A".repeat(43), "short", "a".repeat(100), "../../etc/passwd"]) {
    await v.goto(`/s/${bad}`);
    await expect(v.getByText("That page doesn't exist").filter({ visible: true }), bad).toHaveCount(1);
    await expect(v.locator("[data-shared-review]:visible")).toHaveCount(0);
  }
  const doc = await admin().from("documents").select("id").eq("user_id", user.id).single();
  expect((await v.request.get(`/s/${"A".repeat(43)}/pdf/${doc.data!.id}`)).status()).toBe(404);
  expect((await v.request.get(`/s/${token}/pdf/${crypto.randomUUID()}`)).status()).toBe(404); // right token, wrong document
  expect((await v.request.get(`/s/${token}/pdf/${doc.data!.id}`)).status()).toBe(200);

  // expire it
  await admin().from("share_links").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("token", token);
  await v.goto(url);
  await expect(v.getByText("That page doesn't exist").filter({ visible: true })).toHaveCount(1);
  expect((await v.request.get(`/s/${token}/pdf/${doc.data!.id}`)).status()).toBe(404);
  await visitor.close();
});
