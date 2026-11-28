// Screenshots of the /lab design prototypes (mock mode only).
// Usage: VERBATIM_MOCK_DELAY_MS=2500 scripts/with-mock-server.sh node scripts/lab-shots.mjs
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const OUT = "docs/screenshots/lab";
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();

async function open(page, lab) {
  await page.goto(`${BASE}/lab/${lab}`);
  await page.locator("[data-hl-item]").first().waitFor({ timeout: 40000 }).catch(() => {});
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.waitForTimeout(1200);
}
async function setTheme(page, want) {
  const btn = page.getByRole("button", { name: "Toggle theme" });
  const isDark = await page.locator("[data-lt]").first().getAttribute("data-lt");
  if (isDark !== want) await btn.click();
  await page.waitForTimeout(300);
}

for (const width of [1440, 390]) {
  for (const theme of ["light", "dark"]) {
    const ctx = await browser.newContext({ viewport: { width, height: width > 600 ? 900 : 844 } });
    const page = await ctx.newPage();
    const tag = `${width}-${theme}`;

    await open(page, "a");
    await setTheme(page, theme);
    await page.locator("[data-row]").nth(2).locator("button").click();
    await page.waitForTimeout(2200);
    await page.screenshot({ path: `${OUT}/a-${tag}.png` });

    await open(page, "b");
    await setTheme(page, theme);
    await page.locator("tbody tr").nth(2).click();
    await page.waitForTimeout(2200);
    await page.screenshot({ path: `${OUT}/b-${tag}.png` });
    if (width > 600 && theme === "light") {
      await page.keyboard.press("Control+k");
      await page.keyboard.type("renew");
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${OUT}/b-palette-${tag}.png` });
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Run review" }).click();
      await page.waitForTimeout(1300);
      await page.screenshot({ path: `${OUT}/b-scanning-${tag}.png` });
    }

    await open(page, "c");
    await setTheme(page, theme);
    if (width > 600) {
      await page.waitForTimeout(800);
      await page.locator("button[aria-label], [aria-label='Margin notes'] button").nth(1).hover().catch(() => {});
      await page.waitForTimeout(900);
    }
    await page.screenshot({ path: `${OUT}/c-${tag}.png` });
    if (width > 600) {
      await page.evaluate(() => document.querySelector("[data-pdf-scroll]").scrollTo({ top: 99999 }));
      await page.waitForTimeout(1200);
      await page.locator("[aria-label='Margin notes'] button").nth(1).hover().catch(() => {});
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${OUT}/c-page2-${tag}.png` });
    }
    if (theme === "light") {
      await page.getByRole("tab", { name: "Grid" }).click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${OUT}/c-grid-${tag}.png`, fullPage: false });
    }
    await ctx.close();
  }
}
await browser.close();
