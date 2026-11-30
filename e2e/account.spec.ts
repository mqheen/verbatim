import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { admin, filesUnder, rowCount } from "./admin";
import { expect, signIn, test } from "./fixtures";

// Privacy page, data download, and deleting an account for real.

const pdf = () => readFileSync("samples/sample-services-agreement.pdf");

async function reviewOnePdf(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.locator('input[accept="application/pdf"]').setInputFiles([{ name: "lease-a.pdf", mimeType: "application/pdf", buffer: pdf() }]);
  await page.getByRole("button", { name: /^Review 1 document/ }).click();
  await expect(page.getByText("1 reviewed").first()).toBeVisible({ timeout: 40_000 });
}

// Reads a zip by its central directory (stored or deflated entries).
function unzip(buf: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    out.set(name, method === 0 ? raw : inflateRawSync(raw));
    p += 46 + nameLen;
  }
  return out;
}

test("the privacy page says what is stored, how long, who sees it, and how to delete", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("What Verbatim keeps");
  for (const text of [/sent to the Claude API/, /30 days/, /No advertising|no advertising/, /Delete my account and all data/, /Not legal advice/]) await expect(page.getByText(text).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Privacy" }).first()).toBeVisible(); // in the footer
});

test("signed out, Settings asks you to sign in", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByText("Sign in to see your settings")).toBeVisible();
  expect((await page.request.get("/api/account/export")).status()).toBe(401);
  expect((await page.request.delete("/api/account", { data: { confirm: "delete my account" } })).status()).toBe(401);
});

test("Download my data gives a zip with the data and the PDFs, and no share token", async ({ page }) => {
  const user = await signIn(page);
  await reviewOnePdf(page);
  const review = await admin().from("reviews").select("id").eq("user_id", user.id).single();
  const secretToken = "S".repeat(43);
  await admin().from("share_links").insert({ token: secretToken, review_id: review.data!.id, user_id: user.id, show_owner: true });
  const res = await page.request.get("/api/account/export");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/zip");
  const files = unzip(await res.body());
  const names = [...files.keys()];
  expect(names).toContain("data.json");
  const pdfName = names.find((n) => n.endsWith("lease-a.pdf"));
  expect(pdfName).toBeTruthy();
  expect(files.get(pdfName!)!.subarray(0, 4).toString()).toBe("%PDF");
  const data = JSON.parse(files.get("data.json")!.toString());
  expect(data.account.email).toBe(user.email);
  expect(data.reviews).toHaveLength(1);
  expect(data.reviews[0].documents[0].fileName).toBe("lease-a.pdf");
  expect(data.reviews[0].documents[0].pdf).toBe(pdfName);
  expect(data.reviews[0].documents[0].answers.length).toBeGreaterThan(5);
  expect(data.usage).toHaveLength(1);
  expect(data.reviews[0].shareLinks).toHaveLength(1);
  expect(JSON.stringify(data)).not.toContain(secretToken); // a share link is listed, but its address (the secret) is not

  // the button on the Settings page offers the same file
  await page.goto("/settings");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download my data" }).click()]);
  expect(download.suggestedFilename()).toBe("verbatim-my-data.zip");
});

test("deleting the account needs the exact phrase, and then removes the rows, the files and the sign-in", async ({ page }) => {
  const user = await signIn(page);
  await reviewOnePdf(page);
  // make a share link too, so it can be checked that it goes
  const review = await admin().from("reviews").select("id").eq("user_id", user.id).single();
  await admin().from("share_links").insert({ token: "T".repeat(43), review_id: review.data!.id, user_id: user.id });
  expect(await filesUnder(user.id)).toBe(1);

  expect((await page.request.delete("/api/account", { data: { confirm: "yes" } })).status()).toBe(400);
  expect(await rowCount("reviews", "user_id", user.id)).toBe(1);

  await page.goto("/settings");
  const button = page.getByRole("button", { name: "Delete my account and all data" });
  await expect(button).toBeDisabled();
  // While the page streams in, the panel can briefly exist twice. It must settle to exactly one.
  const confirmBox = page.getByLabel(/Type delete my account to confirm/);
  await expect(confirmBox).toHaveCount(1);
  await confirmBox.fill("delete my account");
  await button.click();
  await expect(page.getByText("Your account was deleted")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();

  for (const [table, col] of [["reviews", "user_id"], ["documents", "user_id"], ["answers", "user_id"], ["checklists", "user_id"], ["share_links", "user_id"], ["profiles", "id"]] as const) {
    expect(await rowCount(table, col, user.id), table).toBe(0);
  }
  expect(await filesUnder(user.id)).toBe(0);
  const gone = await admin().auth.admin.getUserById(user.id);
  expect(gone.data.user).toBeNull();
  // usage records stay as counts, with no user attached
  const usage = await admin().from("usage").select("user_id").is("user_id", null).limit(1);
  expect(usage.data?.length).toBeGreaterThanOrEqual(1);
  // the shared link no longer shows anything
  const visitor = await page.context().browser()!.newContext();
  const v = await visitor.newPage();
  await v.goto(new URL("/s/" + "T".repeat(43), page.url()).toString());
  await expect(v.getByText("That page doesn't exist").filter({ visible: true })).toHaveCount(1);
  await visitor.close();
});
