import { expect, signIn, test } from "./fixtures";

// Sign-in, tested without Google. The test-only login makes a throwaway user. What can not be
// tested here (the real Google round trip) is listed in docs/V1_LOG.md.

test("signed out: the sample, the live quote check and the saved results all work, and uploading asks for sign-in", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("quote");
  await expect(page.getByText("Sign in with Google to review your own documents.")).toBeVisible();
  await expect(page.locator('input[accept="application/pdf"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Different capitals" }).click();
  await expect(page.locator("[data-live-verdict]")).toHaveAttribute("data-live-verdict", "verified");
  await page.getByRole("button", { name: "Try a contract" }).first().click();
  await expect(page.locator("[data-saved]")).toContainText("Saved from a real Claude run on");
});

test("signed out: the server refuses an uploaded file", async ({ request }) => {
  const res = await request.post("/api/review", {
    multipart: { file: { name: "x.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") }, checklist: JSON.stringify({ id: "c", name: "C", description: "", items: [{ id: "q1", question: "A question?" }] }) },
  });
  expect(res.status()).toBe(401);
  expect((await res.json()).code).toBe("auth_required");
  const inspect = await request.post("/api/inspect", { multipart: { file: { name: "x.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") } } });
  expect(inspect.status()).toBe(401);
});

test("signing in with Google says so plainly when Google is not turned on", async ({ page }) => {
  await page.route("**/auth/v1/settings", (route) => route.fulfill({ json: { external: { google: false, email: true } } }));
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Google sign-in is not turned on for this site yet.")).toBeVisible();
});

test("a cancelled sign-in lands back on the home page with a message", async ({ page }) => {
  await page.goto("/auth/callback?error=access_denied");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("Sign-in cancelled")).toBeVisible();
  await page.goto("/auth/callback");
  await expect(page.getByText("Could not sign you in")).toBeVisible();
});

test("the after-sign-in address can not leave the site", async ({ request }) => {
  const res = await request.get("/auth/callback?code=nope&next=https://evil.example", { maxRedirects: 0 });
  expect(res.headers()["location"] ?? "").not.toContain("evil.example");
});

test("signed in: the account menu shows the name, the upload area appears, and signing out works", async ({ page }) => {
  const signedIn = await signIn(page);
  await page.goto("/");
  await expect(page.getByRole("button", { name: /Account menu for Test Person/ })).toBeVisible();
  await expect(page.locator('input[accept="application/pdf"]')).toHaveCount(1);
  await expect(page.getByText(/Kept for 30 days, then deleted/)).toBeVisible();
  await page.getByRole("button", { name: /Account menu/ }).click();
  const nav = page.getByRole("navigation", { name: "Account" });
  await expect(nav).toContainText(signedIn.email);
  for (const name of ["History", "Usage", "Settings"]) await expect(nav.getByRole("link", { name })).toBeVisible();
  await nav.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await expect(page.getByText("Sign in with Google to review your own documents.")).toBeVisible();
});

test("an expired session is reported, not crashed on", async ({ page }) => {
  await signIn(page);
  await page.goto("/");
  await page.context().clearCookies();
  const res = await page.request.post("/api/checklists", { data: { checklist: {} } });
  expect(res.status()).toBe(401);
  expect((await res.json()).code).toBe("auth_required");
});
