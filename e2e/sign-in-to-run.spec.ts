import { randomUUID } from "node:crypto";
import { admin, rowCount } from "./admin";
import { expect, signIn, test } from "./fixtures";
import { TEMPLATES } from "../src/lib/templates";

// Running anything through the model needs an account. Signed out, a sample shows its saved
// results and nothing more. These tests check that nothing a signed-out visitor can do, in the page
// or against the server, starts a model call or spends a usage slot.

type P = import("@playwright/test").Page;
const rows = (page: P) => page.locator("[data-ledger-row]:visible");

async function usageRows(): Promise<number> {
  const { count, error } = await admin().from("usage").select("*", { count: "exact", head: true });
  if (error) throw new Error(error.message);
  return count ?? 0;
}

test("signed out: every sample shows its saved results with a note, and no way to start a model call is offered", async ({ page }) => {
  // Any request to the review routes is a model call (or the start of one). There must be none.
  const calls: string[] = [];
  await page.route(/\/api\/reviews?(\/|\?|$)/, async (route) => {
    calls.push(`${route.request().method()} ${route.request().url()}`);
    await route.continue();
  });
  const before = await usageRows();

  for (const label of ["Try a research paper", "Try a contract", "Try a privacy policy"]) {
    await page.goto("/");
    await page.locator('section[aria-labelledby="hero-title"]').getByRole("button", { name: label }).click();
    await expect(page.locator("[data-saved]").first()).toContainText("Saved from a real Claude run on");
    await expect(rows(page).first()).toBeVisible();
    // a note in place of the button
    await expect(page.getByRole("button", { name: "Run it live" })).toHaveCount(0);
    await expect(page.locator("[data-sign-in-to-run]")).toContainText("Sign in to run it live");
    // and no box to ask a new question, which would be a model call too
    await expect(page.locator("#ask-more")).toHaveCount(0);
    await expect(page.locator("[data-ask-locked]")).toContainText("Sign in to ask a new question");
  }

  // The command palette does not offer to ask free text as a question.
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog").getByRole("combobox").or(page.getByRole("dialog").getByRole("textbox")).first().fill("what is the notice period");
  await expect(page.getByText("Ask this as a new question")).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Step 2's sample buttons open the saved results too, and the Review button explains instead of running.
  await page.locator("[data-new-review]:visible").click();
  await page.getByRole("button", { name: "Try a research paper" }).last().click();
  await expect(page.locator("[data-saved]").first()).toBeVisible();
  const rail = page.getByRole("button", { name: "Show checklist and documents" });
  if (await rail.isVisible().catch(() => false)) await rail.click();
  await page.getByRole("button", { name: /^Review 1 document/ }).locator("visible=true").click();
  await expect(page.getByText("Sign in to run it live").first()).toBeVisible();

  expect(calls).toEqual([]); // no request reached the review routes
  expect(await usageRows()).toBe(before); // and no usage slot was taken
});

test("signed out: the server refuses every kind of review request before anything is spent", async ({ request }) => {
  const before = await usageRows();
  const checklist = JSON.stringify(TEMPLATES.find((t) => t.id === "ml_papers"));
  const forms: Record<string, Record<string, string | { name: string; mimeType: string; buffer: Buffer }>> = {
    "a listed sample (the paper)": { sample: "sample-research-paper.pdf", checklist },
    "a listed sample (the contract)": { sample: "sample-services-agreement.pdf", checklist },
    "a name that is not a sample": { sample: "nope.pdf", checklist },
    "a saved document": { documentId: randomUUID(), checklist },
    "an uploaded file": { file: { name: "x.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") }, checklist },
    "nothing at all": {},
  };
  for (const [what, multipart] of Object.entries(forms)) {
    const res = await request.post("/api/review", { multipart });
    expect(res.status(), what).toBe(401);
    const text = await res.text();
    expect(JSON.parse(text).code, what).toBe("auth_required");
    expect(text, what).not.toContain('"type":"stage"'); // no review was started
  }
  expect((await request.post("/api/inspect", { multipart: { file: { name: "x.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") } } })).status()).toBe(401);
  expect((await request.post("/api/reviews", { data: { title: "x", checklist: JSON.parse(checklist) } })).status()).toBe(401);
  expect(await usageRows()).toBe(before); // not even a reserved slot
});

test("signed in: Run it live works, and the run is charged to that user's daily limit", async ({ page }) => {
  const user = await signIn(page);
  await page.goto("/");
  await page.locator('section[aria-labelledby="hero-title"]').getByRole("button", { name: "Try a contract" }).click();
  await expect(page.locator("[data-saved]").first()).toBeVisible();
  await expect(page.locator("[data-sign-in-to-run]")).toHaveCount(0);
  expect(await rowCount("usage", "user_id", user.id)).toBe(0); // looking at saved results costs nothing

  await page.getByRole("button", { name: "Run it live" }).click();
  await expect(page.locator("[data-saved]")).toHaveCount(0);
  await expect(rows(page)).toHaveCount(12, { timeout: 40_000 });
  expect(await rowCount("usage", "user_id", user.id)).toBe(1); // one slot, taken for this user

  await page.goto("/usage");
  await expect(page.locator("[data-usage-today]:visible")).toHaveText(/1\s*of 10/);
});
