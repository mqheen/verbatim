import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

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
    const buttons = await hero.getByRole("button", { name: /^Try a / }).allInnerTexts();
    expect(buttons.map((t) => t.trim())).toEqual(["Try a research paper", "Try a contract", "Try a privacy policy"]);
    // the working quote check is part of the hero, and there is no separate section for it
    await expect(hero.locator("[data-hero-quote-check]")).toBeVisible();
    await expect(hero.getByRole("heading", { name: "Try the quote check" })).toBeVisible();
    await expect(page.getByText("Check a quote yourself")).toHaveCount(0);
    await expect(page.locator("[data-quote-check-section]")).toHaveCount(0);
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

  test("below the hero: the preview, then Step 1 and Step 2", async ({ page }) => {
    await page.goto("/");
    const y = async (sel: string) => (await page.locator(sel).first().evaluate((el) => el.getBoundingClientRect().top + window.scrollY));
    const hero = await y('section[aria-labelledby="hero-title"]');
    const preview = await y("[data-preview]");
    const step1 = await page.getByText("Step 1", { exact: true }).first().evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    const step2 = await page.getByText("Step 2", { exact: true }).first().evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    expect(hero).toBeLessThan(preview);
    expect(preview).toBeLessThan(step1);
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

test.describe("the research paper sample", () => {
  test("Try a research paper shows the saved review of the paper, with its credit and the sign-in note", async ({ page }) => {
    await page.goto("/");
    await page.locator('section[aria-labelledby="hero-title"]').getByRole("button", { name: "Try a research paper" }).click();
    await expect(page.locator("[data-ledger-row]:visible")).toHaveCount(12, { timeout: 15_000 });
    await expect(page.locator("[data-saved]").first()).toContainText("Saved from a real Claude run on 2 Dec 2026");
    // signed out there is no Run it live button, only a note (running it needs an account)
    await expect(page.getByRole("button", { name: "Run it live" })).toHaveCount(0);
    await expect(page.locator("[data-sign-in-to-run]")).toContainText("Sign in to run it live");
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

// ---- the quote check in the hero -------------------------------------------------------------

const paperEntry = saved.entries["sample-research-paper.pdf"];
const limitsQuote = paperEntry.review.answers.find((a) => a.itemId === "limitations")!.quotes[0];
const words = (t: string) => t.toLowerCase().replace(/-\s+/g, "").match(/[\p{L}\p{N}]+/gu)?.join(" ");

test.describe("the hero quote check", () => {
  const card = (page: P) => page.locator("[data-hero-quote-check]");
  const verdict = (page: P) => card(page).locator("[data-live-verdict]");

  test("it starts on a real quote from the paper's saved review, already verified, with its page and match details", async ({ page }) => {
    await page.goto("/");
    await expect(card(page).getByRole("textbox", { name: "Quote to check" })).toHaveValue(limitsQuote.text);
    await expect(verdict(page)).toHaveAttribute("data-live-verdict", "verified");
    await expect(verdict(page)).toContainText(`Verified · p.${limitsQuote.page}`);
    await expect(verdict(page).locator("[data-qc-readout]")).toContainText("Exact match");
    await expect(card(page).getByRole("heading", { name: "Try the quote check" })).toBeVisible();
    // it is the paper's text, not the contract's
    await expect(card(page)).not.toContainText("Agreement");
  });

  test("each example gets the verdict the real check gives it", async ({ page }) => {
    await page.goto("/");
    await expect(card(page).getByRole("button")).toHaveText(["A real quote", "One number changed", "Different capitals", "Too short"]);
    await card(page).getByRole("button", { name: "One number changed" }).click();
    await expect(verdict(page)).toHaveAttribute("data-live-verdict", "thrown_out");
    await expect(verdict(page)).toContainText("This text is not in the document");
    // it differs from the real quote in one number
    const box = card(page).getByRole("textbox", { name: "Quote to check" });
    const changed = await box.inputValue();
    expect(changed).not.toBe(limitsQuote.text);
    expect(changed.length).toBe(limitsQuote.text.length);
    await card(page).getByRole("button", { name: "Too short" }).click();
    await expect(verdict(page)).toHaveAttribute("data-live-verdict", "thrown_out");
    await expect(verdict(page)).toContainText("Too short");
    // capitals are ignored by the check, so this one is verified
    await card(page).getByRole("button", { name: "Different capitals" }).click();
    await expect(verdict(page)).toHaveAttribute("data-live-verdict", "verified");
    await card(page).getByRole("button", { name: "A real quote" }).click();
    await expect(verdict(page)).toHaveAttribute("data-live-verdict", "verified");
    await expect(card(page).getByRole("button", { name: "A real quote" })).toHaveAttribute("aria-pressed", "true");
  });

  test("a quote typed from anywhere in the paper is verified with its own page, and invented text is thrown out", async ({ page }) => {
    await page.goto("/");
    const box = card(page).getByRole("textbox", { name: "Quote to check" });
    const compute = paperEntry.review.answers.find((a) => a.itemId === "compute")!.quotes[0];
    await box.fill(compute.text);
    await expect(verdict(page)).toHaveAttribute("data-live-verdict", "verified");
    await expect(verdict(page)).toContainText(`Verified · p.${compute.page}`);
    await box.fill("The authors report that every model was trained on a single laptop in an afternoon.");
    await expect(verdict(page)).toHaveAttribute("data-live-verdict", "thrown_out");
    await expect(card(page).locator("[data-qc-excerpt]")).toHaveCount(0);
    await box.fill("");
    await expect(verdict(page)).toHaveAttribute("data-live-verdict", "empty");
  });

  test("a quote typed before the page has finished loading is kept, and checked", async ({ page }) => {
    // Typing as early as the box exists, before the page's scripts have taken over. The box used to be
    // rewritten to its starting text then, and the verdict could end up about something else.
    const compute = paperEntry.review.answers.find((a) => a.itemId === "compute")!.quotes[0];
    await page.goto("/", { waitUntil: "commit" });
    const box = card(page).getByRole("textbox", { name: "Quote to check" });
    await box.waitFor();
    await box.fill(compute.text);
    await expect(verdict(page)).toHaveAttribute("data-live-verdict", "verified", { timeout: 15_000 });
    await expect(verdict(page)).toContainText(`Verified · p.${compute.page}`);
    await expect(box).toHaveValue(compute.text);
    await page.waitForTimeout(1500); // and it stays that way once everything has loaded
    await expect(box).toHaveValue(compute.text);
    await expect(verdict(page)).toContainText(`Verified · p.${compute.page}`);
  });

  test("under the verdict it shows only two or three lines of the page, with the quote marked", async ({ page }) => {
    await page.goto("/");
    const excerpt = card(page).locator("[data-qc-excerpt]");
    await expect(excerpt).toBeVisible();
    await expect(card(page).getByText(`Page ${limitsQuote.page}, where it was found`)).toBeVisible();
    const lines = ((await excerpt.textContent()) ?? "").split("\n");
    expect(lines.length).toBeGreaterThanOrEqual(2);
    expect(lines.length).toBeLessThanOrEqual(3);
    expect(words((await excerpt.locator("mark").allInnerTexts()).join(" "))).toBe(words(limitsQuote.text));
    expect((await excerpt.boundingBox())!.height).toBeLessThan(110); // a few lines, not an excerpt
    // the capitals variant marks the paper's own words, in the paper's capitals
    await card(page).getByRole("button", { name: "Different capitals" }).click();
    expect(words((await excerpt.locator("mark").allInnerTexts()).join(" "))).toBe(words(limitsQuote.text));
    expect((await excerpt.locator("mark").allInnerTexts()).join(" ")).toContain("Our experiments");
  });

  test("the card keeps its height from one verdict to the next, so the hero does not jump", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const heights: number[] = [];
    for (const name of ["A real quote", "One number changed", "Too short", "Different capitals"]) {
      await card(page).getByRole("button", { name }).click();
      await expect(verdict(page)).not.toHaveAttribute("data-live-verdict", "loading");
      heights.push((await card(page).boundingBox())!.height);
    }
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(4);
  });

  for (const [w, h] of [[1440, 900], [1024, 768]] as const) {
    test(`at ${w} it sits beside the headline, is short, and does not push the page sideways`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/");
      const head = await page.locator("#hero-title").boundingBox();
      const box = await card(page).boundingBox();
      expect(head && box).toBeTruthy();
      expect(box!.x).toBeGreaterThanOrEqual(head!.x + head!.width - 40); // to the right of the headline
      expect(box!.y).toBeLessThan(head!.y + head!.height); // level with the headline, not below it
      expect(box!.x + box!.width).toBeLessThanOrEqual(w);
      expect(box!.height).toBeLessThan(520); // noticeably shorter than the old one
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  }

  test("at 390 it is below the buttons and fits the screen", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const buttons = page.locator('section[aria-labelledby="hero-title"]').getByRole("button", { name: /^Try a / });
    const last = await buttons.last().boundingBox();
    const box = await card(page).boundingBox();
    expect(box!.y).toBeGreaterThan(last!.y + last!.height); // under the sample buttons
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await card(page).getByRole("button", { name: "One number changed" }).click();
    await expect(verdict(page)).toHaveAttribute("data-live-verdict", "thrown_out");
  });
});
