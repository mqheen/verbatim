// Takes screenshots of key screens in mock mode, for reviewing the design.
// Usage: scripts/with-mock-server.sh node scripts/shots.mjs [scenario...]
// Writes docs/screenshots/work/<scenario>-<width>-<theme>.png
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const OUT = process.env.SHOTS_DIR ?? "docs/screenshots/work";
const WIDTHS = (process.env.WIDTHS ?? "1440,390").split(",").map(Number);
const THEMES = (process.env.THEMES ?? "light,dark").split(",");
const REDUCED = process.env.REDUCED === "1";
mkdirSync(OUT, { recursive: true });

// Pick an item from the More menu.
async function more(page, name) {
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitemcheckbox", { name }).or(page.getByRole("menuitem", { name })).first().click();
}

const scenarios = {
  async home(page) {
    await page.goto(BASE + (process.env.PATH_SUFFIX ?? "/"));
    await page.waitForLoadState("networkidle");
  },
  async results(page) {
    await page.goto(BASE + "/");
    await page.getByRole("button", { name: "Try a contract" }).first().click();
    await page.locator("[data-cell-status=found]").first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(800);
  },
  async matrix(page) {
    await scenarios.results(page);
    await page.getByRole("tab", { name: /Matrix/ }).click();
    await page.locator("[data-cell-status]").first().hover();
    await page.waitForTimeout(300);
  },
  async filtered(page) {
    await scenarios.results(page);
    await page.getByRole("tab", { name: /^Found/ }).click();
    await page.locator("[data-cell-status=found]").first().focus();
    await page.waitForTimeout(300);
  },
  async detail(page) {
    await scenarios.results(page);
    await page.locator("[data-cell-status=found]").first().click();
    await page.waitForTimeout(2500);
  },
  async viewer(page) {
    await scenarios.detail(page);
    await page.locator("[data-hl-item]").first().waitFor({ timeout: 15000 });
  },
  async "viewer-next"(page) {
    await scenarios.viewer(page);
    await page.getByRole("button", { name: /^Next/ }).click();
    await page.waitForTimeout(300);
    await page.getByRole("button", { name: /^Next/ }).click();
    await page.waitForTimeout(2000);
  },
  async "viewer-click"(page) {
    await scenarios.viewer(page);
    const marker = page.locator("button[aria-label^='Question']").last();
    await marker.scrollIntoViewIfNeeded();
    await marker.click();
    await page.waitForTimeout(2000);
  },
  async "viewer-zoom"(page) {
    await scenarios.viewer(page);
    await more(page, "Zoom controls");
    await page.getByRole("button", { name: "Zoom in" }).click();
    await page.getByRole("button", { name: "Zoom in" }).click();
    await page.waitForTimeout(2000);
  },
  async running(page) {
    await page.goto(BASE + "/");
    await page.getByRole("button", { name: "Try a contract" }).first().click();
    await page.getByText(/working on the document|reading the document/).waitFor({ timeout: 15000 });
    await page.waitForTimeout(900);
  },
  async replay(page) {
    await scenarios.results(page);
    await more(page, "Replay the quote check");
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await page.waitForTimeout(Number(process.env.REPLAY_WAIT ?? 5500));
  },
  async "replay-done"(page) {
    await scenarios.results(page);
    await more(page, "Replay the quote check");
    const skip = page.getByRole("button", { name: "Skip to summary" });
    if (await skip.count()) await skip.click();
    await page.waitForTimeout(500);
  },
  async compare(page) {
    await page.goto(BASE + "/");
    const buf = (await import("node:fs")).readFileSync("samples/sample-services-agreement.pdf");
    await page.locator("input[accept=\"application/pdf\"]").setInputFiles(["Services Agreement.pdf", "Services Agreement v2.pdf"].map((name) => ({ name, mimeType: "application/pdf", buffer: buf })));
    await page.getByRole("button", { name: /^Review 2 documents/ }).click();
    await page.getByText("2 reviewed").first().waitFor({ timeout: 40000 });
    await page.getByRole("tab", { name: /Compare/ }).click();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
  },
  async palette(page) {
    await scenarios.results(page);
    await page.keyboard.press("Control+k");
    await page.keyboard.type("renew");
    await page.waitForTimeout(300);
  },
  async notes(page) {
    await scenarios.viewer(page);
    await more(page, "Side notes");
    await page.waitForTimeout(1500);
  },
  async loupe(page) {
    await scenarios.viewer(page);
    await more(page, "Magnifier");
    await page.mouse.move(1000, 600);
    await page.mouse.move(1010, 604);
    await page.waitForTimeout(500);
  },
  async hoverrow(page) {
    await scenarios.viewer(page);
    await page.locator("[data-ledger-row]").nth(4).hover();
    await page.waitForTimeout(500);
  },
  async replaytl(page) {
    await scenarios.results(page);
    await more(page, "Replay the quote check");
    await page.getByRole("button", { name: "Skip to summary" }).click();
    await page.getByRole("button", { name: "Step back to the previous quote" }).click();
    await page.waitForTimeout(500);
  },
  async gallery(page) {
    await page.goto(BASE + "/");
    await page.getByRole("button", { name: "Templates" }).click();
    await page.waitForTimeout(500);
  },
  async editor(page) {
    await page.goto(BASE + "/");
    await page.getByRole("button", { name: "Remove question 3" }).click();
    await page.getByRole("button", { name: "Add guidance for question 1", exact: true }).click();
    await page.getByRole("textbox", { name: "Guidance for question 1", exact: true }).fill("Only count a state or country that is named.");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.waitForTimeout(500);
  },
  async mismatch(page) {
    await page.goto(BASE + "/");
    await page.locator("input[accept=\"application/pdf\"]").setInputFiles("samples/sample-privacy-policy.pdf");
    await page.getByText(/looks like a privacy policy/).waitFor({ timeout: 15000 });
    await page.waitForTimeout(300);
  },
  async batch(page) {
    // Five documents with one simulated failure. Files are named for the mock hooks.
    await page.goto(BASE + "/");
    const names = ["lease-a.pdf", "lease-b.pdf", "fail-me.pdf", "lease-d.pdf", "lease-e.pdf"];
    const buf = (await import("node:fs")).readFileSync("samples/sample-services-agreement.pdf");
    await page.locator("input[accept=\"application/pdf\"]").setInputFiles(names.map((name) => ({ name, mimeType: "application/pdf", buffer: buf })));
    await page.getByText("5 pages", { exact: false }).first().waitFor({ timeout: 1000 }).catch(() => {});
    await page.getByRole("button", { name: /^Review 5 documents/ }).click();
    await page.locator("[data-cell-status=found]").first().waitFor({ timeout: 40000 });
    await page.getByRole("button", { name: "Retry" }).first().waitFor({ timeout: 40000 });
    await page.waitForTimeout(600);
  },
  async cancel(page) {
    await page.goto(BASE + "/");
    const buf = (await import("node:fs")).readFileSync("samples/sample-services-agreement.pdf");
    await page.locator("input[accept=\"application/pdf\"]").setInputFiles(["a.pdf", "b.pdf", "c.pdf"].map((name) => ({ name, mimeType: "application/pdf", buffer: buf })));
    await page.getByRole("button", { name: /^Review 3 documents/ }).click();
    await page.getByRole("button", { name: "Cancel" }).first().waitFor({ timeout: 15000 });
    await page.waitForTimeout(500);
  },
  async cost(page) {
    await scenarios.batch(page);
    await page.getByRole("button", { name: /Show breakdown/ }).click().catch(() => {});
    await page.waitForTimeout(300);
  },
  async exportmenu(page) {
    await scenarios.results(page);
    await page.getByRole("button", { name: "Export results" }).click();
    await page.waitForTimeout(300);
  },
  async print(page) {
    await scenarios.results(page);
    await page.emulateMedia({ media: "print" });
    await page.waitForTimeout(300);
  },
};

const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(scenarios);
const browser = await chromium.launch();
try {
  for (const name of wanted) {
    for (const width of WIDTHS) {
      for (const theme of THEMES) {
        const ctx = await browser.newContext({
          viewport: { width, height: width < 600 ? 844 : 900 },
          colorScheme: theme,
          reducedMotion: REDUCED ? "reduce" : "no-preference",
          deviceScaleFactor: 1,
        });
        const page = await ctx.newPage();
        page.on("pageerror", (e) => console.error(`[${name} ${width} ${theme}] page error:`, e.message));
        try {
          await scenarios[name](page);
          await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" }); // the dev-only badge
          await page.waitForTimeout(Number(process.env.SETTLE_MS ?? 0)); // lets toasts go away
          const file = `${OUT}/${name}${process.env.TAG ? "-" + process.env.TAG : ""}-${width}-${theme}.png`;
          await page.screenshot({ path: file, fullPage: process.env.FULL !== "0" });
          console.log("saved", file);
        } catch (e) {
          console.error(`[${name} ${width} ${theme}] failed:`, e.message);
        }
        await ctx.close();
      }
    }
  }
} finally {
  await browser.close();
}
