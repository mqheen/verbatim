import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { TEMPLATES } from "../src/lib/templates";

// The home page: a clean hero, a preview built from a real saved review, the working quote check in
// its own section, and the three samples. Mock model; nothing here calls Claude.

const saved = JSON.parse(readFileSync("src/lib/saved-results.json", "utf8")) as {
  entries: Record<string, { items: { id: string; question: string }[]; review: { answers: { itemId: string; status: string; quotes: { text: string; page: number }[] }[] } }>;
};
const paper = saved.entries["sample-research-paper.pdf"];
const compute = paper.review.answers.find((a) => a.itemId === "compute")!;
const computeQuestion = paper.items.find((i) => i.id === "compute")!.question;

type P = import("@playwright/test").Page;
const opacityOf = (page: P, sel: string) => page.locator(sel).first().evaluate((el) => Number(getComputedStyle(el).opacity));

test.describe("hero and layout", () => {
  test("the hero is the headline, a short line and three sample buttons, in that order", async ({ page }) => {
    await page.goto("/");
    const hero = page.locator('section[aria-labelledby="hero-title"]');
    await expect(hero.getByRole("heading", { level: 1 })).toContainText("Every answer carries a quote");
    await expect(hero).toContainText("research papers, contracts, privacy policies or leases");
    const buttons = await hero.getByRole("button").allInnerTexts();
    expect(buttons.map((t) => t.trim())).toEqual(["Try a research paper", "Try a contract", "Try a privacy policy"]);
    // nothing busy beside it: the quote check is not in the hero
    await expect(hero.locator("[data-live-verdict]")).toHaveCount(0);
    await expect(hero.getByText("Try the quote check")).toHaveCount(0);
  });

  test("the note under the buttons is true for all three samples, and credits the real paper", async ({ page }) => {
    await page.goto("/");
    const note = page.locator("[data-sample-note]");
    await expect(note).toContainText("Nothing to upload.");
    await expect(note).toContainText("The research paper is real");
    await expect(note).toContainText("The contract and the privacy policy are fictional.");
    await expect(note.getByRole("link", { name: "arXiv:2611.41215" })).toHaveAttribute("href", "https://arxiv.org/abs/2611.41215");
    await expect(note.getByRole("link", { name: "CC BY 4.0" })).toHaveAttribute("href", "https://creativecommons.org/licenses/by/4.0/");
    await expect(page.getByText("Reviews a fictional sample document")).toHaveCount(0);
  });

  test("below the hero: the preview, then Check a quote yourself, then Step 1 and Step 2", async ({ page }) => {
    await page.goto("/");
    const y = async (sel: string) => (await page.locator(sel).first().evaluate((el) => el.getBoundingClientRect().top + window.scrollY));
    const hero = await y('section[aria-labelledby="hero-title"]');
    const preview = await y("[data-preview]");
    const check = await y("[data-quote-check-section]");
    const step1 = await page.getByText("Step 1", { exact: true }).first().evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    const step2 = await page.getByText("Step 2", { exact: true }).first().evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    expect(hero).toBeLessThan(preview);
    expect(preview).toBeLessThan(check);
    expect(check).toBeLessThan(step1);
    expect(step1).toBeLessThanOrEqual(step2);
  });
});

test.describe("the preview", () => {
  test("it shows a real saved answer: the question, the model's quote, the page and the match details", async ({ page }) => {
    await page.goto("/");
    const p = page.locator("[data-preview]");
    await expect(p.locator("[data-pv-question]")).toHaveText(computeQuestion);
    await expect(p.locator("[data-pv-answer]")).toContainText(compute.quotes[0].text);
    await expect(p).toContainText(`Page ${compute.quotes[0].page} of the document`);
    await expect(p.locator("[data-pv-readout]")).toContainText("Exact match");
    // the highlight is on the quote's own words
    const marked = (await p.locator("[data-pv-highlight] mark").allInnerTexts()).join(" ");
    const words = (t: string) => t.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(" ");
    expect(words(marked)).toBe(words(compute.quotes[0].text));
    // the credit for the real paper is next to it
    await expect(p.locator("[data-credit]")).toContainText("Structure-Aligned Tokenization");
    await expect(p.locator("[data-credit]")).toContainText("CC BY 4.0");
  });

  test("it waits until it is in view, plays once for under three seconds, using only opacity and transform, and leaves scrolling alone", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    const state = page.locator("[data-pv-state]");
    // below the fold: nothing has played, and the steps are not visible yet
    await expect(state).toHaveAttribute("data-pv-state", "idle");
    expect(await opacityOf(page, "[data-pv-question]")).toBe(0);
    expect(await opacityOf(page, "[data-pv-verified]")).toBe(0);

    await page.evaluate(() => document.querySelector("[data-preview]")!.scrollIntoView({ block: "center" }));
    const before = await page.evaluate(() => window.scrollY);
    await expect(state).toHaveAttribute("data-pv-state", "play");

    // what is animating, and for how long
    const anims = await page.evaluate(() =>
      document
        .querySelector(".pv")!
        .getAnimations({ subtree: true })
        .map((a) => {
          const e = a.effect as KeyframeEffect;
          return { end: e.getComputedTiming().endTime as number, props: [...new Set(e.getKeyframes().flatMap((k) => Object.keys(k)))].filter((k) => !["offset", "easing", "composite", "computedOffset"].includes(k)) };
        }),
    );
    expect(anims.length).toBeGreaterThanOrEqual(5);
    for (const a of anims) expect(a.props.every((p) => p === "opacity" || p === "transform")).toBe(true);
    expect(Math.max(...anims.map((a) => a.end))).toBeLessThanOrEqual(3000);

    // by the end every step is shown, and the Verified mark has landed
    await expect.poll(() => opacityOf(page, "[data-pv-verified]"), { timeout: 4000 }).toBe(1);
    expect(await opacityOf(page, "[data-pv-question]")).toBe(1);
    expect(await opacityOf(page, "[data-pv-highlight]")).toBe(1);
    // the page did not scroll by itself, and nothing is locked
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).not.toBe("hidden");
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType)).toBe("none");

    // scrolling away and back does not play it again
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.evaluate(() => document.querySelector("[data-preview]")!.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(300);
    expect(await opacityOf(page, "[data-pv-verified]")).toBe(1);
    expect(await opacityOf(page, "[data-pv-question]")).toBe(1);
  });

  test("clicking it opens the full sample review, with the paper's credit", async ({ page }) => {
    await page.goto("/");
    await page.locator("[data-pv-open]").click();
    await expect(page.locator("[data-ledger-row]:visible")).toHaveCount(12, { timeout: 15_000 });
    await expect(page.locator("[data-saved]").first()).toBeVisible();
    await expect(page.locator("[data-credit]:visible").first()).toContainText("CC BY 4.0");
    // the saved answers are the real ones: 7 found, 5 not in the document, none thrown out
    const found = paper.review.answers.filter((a) => a.status === "found").length;
    expect(found).toBe(7);
    await expect(page.getByRole("button", { name: /^Verified/ }).locator("visible=true")).toContainText(String(found).padStart(2, "0"));
  });
});

test.describe("the preview with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("it is shown finished at once, with nothing animating", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    // no scrolling and no waiting: every step is already shown
    for (const sel of ["[data-pv-question]", "[data-pv-answer]", "[data-pv-verified]", "[data-pv-readout]", "[data-pv-highlight]"]) {
      expect(await opacityOf(page, sel), sel).toBe(1);
    }
    await expect(page.locator("[data-pv-state]")).toHaveAttribute("data-pv-state", "done");
    await page.evaluate(() => document.querySelector("[data-preview]")!.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(400);
    const running = await page.evaluate(() => document.querySelector(".pv")!.getAnimations({ subtree: true }).length);
    expect(running).toBe(0);
    await expect(page.locator("[data-pv-verified]")).toBeVisible();
  });
});

test.describe("Check a quote yourself", () => {
  test("it has its own section and works as before", async ({ page }) => {
    await page.goto("/");
    const section = page.locator("[data-quote-check-section]");
    await expect(section.getByRole("heading", { name: "Check a quote yourself" })).toBeVisible();
    const verdict = section.locator("[data-live-verdict]");
    await expect(verdict).toHaveAttribute("data-live-verdict", "verified"); // the first example is a real quote
    await section.getByRole("button", { name: "One number changed" }).click();
    await expect(verdict).toHaveAttribute("data-live-verdict", "thrown_out");
    await section.getByRole("button", { name: "Too short" }).click();
    await expect(verdict).toHaveAttribute("data-live-verdict", "thrown_out");
    // capitals are ignored by the check, so this one is verified
    await section.getByRole("button", { name: "Different capitals" }).click();
    await expect(verdict).toHaveAttribute("data-live-verdict", "verified");
    await section.getByRole("textbox", { name: "Quote to check" }).fill("this sentence is not anywhere in the contract at all");
    await expect(verdict).toHaveAttribute("data-live-verdict", "thrown_out");
  });
});

test.describe("the research paper sample", () => {
  test("Try a research paper shows the saved review of the paper, with its credit and a way to run it live", async ({ page }) => {
    await page.goto("/");
    await page.locator('section[aria-labelledby="hero-title"]').getByRole("button", { name: "Try a research paper" }).click();
    await expect(page.locator("[data-ledger-row]:visible")).toHaveCount(12, { timeout: 15_000 });
    await expect(page.locator("[data-saved]").first()).toContainText("Saved from a real Claude run on 2 Dec 2026");
    await expect(page.getByRole("button", { name: "Run it live" })).toBeVisible();
    const credit = page.locator("[data-credit]:visible").first();
    await expect(credit.getByRole("link", { name: "arXiv:2611.41215" })).toBeVisible();
    await expect(credit.getByRole("link", { name: "CC BY 4.0" })).toBeVisible();
    // the questions are the research paper checklist's, not the contracts'
    await expect(page.getByText("What hardware and training time or compute budget").first()).toBeVisible();
    // code availability is honestly "not in document"
    const codeRow = page.locator("[data-ledger-row]:visible", { hasText: "Is the code or a trained model released" });
    await expect(codeRow).toContainText("Not in document");
  });

  test("Step 2 lists the three samples in the same order, with the paper's credit", async ({ page }) => {
    await page.goto("/");
    // every sample button on the page, top to bottom: the hero's three, then Step 2's three
    const labels = (await page.getByRole("button", { name: /^Try a / }).allInnerTexts()).map((t) => t.trim());
    expect(labels).toEqual([
      "Try a research paper", "Try a contract", "Try a privacy policy",
      "Try a research paper", "Try a contract", "Try a privacy policy",
    ]);
    // the credit sits right under the Step 2 buttons (the last credit on the page)
    await expect(page.locator("[data-credit]").last()).toContainText("Hyeonseok Kang");
  });

  test("the server reviews the paper by name for a signed-out visitor, and refuses any other name", async ({ request }) => {
    const checklist = JSON.stringify(TEMPLATES.find((t) => t.id === "ml_papers"));
    const ok = await request.post("/api/review", { multipart: { sample: "sample-research-paper.pdf", checklist } });
    expect(ok.status()).toBe(200);
    expect(await ok.text()).toContain('"type":"done"');
    const bad = await request.post("/api/review", { multipart: { sample: "sample-research-paper.PDF", checklist } });
    expect(bad.status()).toBe(400);
    const other = await request.post("/api/review", { multipart: { sample: "../samples/sample-research-paper.pdf", checklist } });
    expect(other.status()).toBe(400);
  });

  test("the paper PDF is served, and is the paper", async ({ request }) => {
    const res = await request.get("/api/samples/sample-research-paper.pdf");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("application/pdf");
    expect((await res.body()).subarray(0, 5).toString()).toBe("%PDF-");
  });
});

test("the Accuracy page says its numbers are for contracts only", async ({ page }) => {
  await page.goto("/eval");
  await expect(page.getByText(/for the contracts checklist only/i).first()).toBeVisible();
  await expect(page.getByText(/research papers, privacy policies and leases have not been measured/i).first()).toBeVisible();
});
