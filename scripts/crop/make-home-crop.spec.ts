// Makes the picture on the home page: a crop of the sample research paper's page that holds the real
// saved answer, with the position of the highlight. Nothing is drawn or staged. The page is drawn by the
// app's own viewer (pdf.js, from the real PDF), and the highlight boxes are the ones the viewer measures
// from the PDF's text layer for the saved, verified quote. This script only reads the page's canvas and
// those boxes, crops around the quote, and saves them.
//
//   CROP_OUT=$PWD scripts/e2e-copy.sh -c playwright.crop.config.ts
//
// (the copy script runs the app from a throwaway copy of the project, so CROP_OUT says where to write
// the results). It writes public/home-paper-page.webp and src/lib/home-crop.json. Nothing here calls
// Claude: the saved review is shown from the repo, and the model is the mock one.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test } from "@playwright/test";
import { getDocumentProxy } from "unpdf";
import { locateQuote, rangeToItems } from "../../src/lib/locate";

const OUT = process.env.CROP_OUT;
const FILE = "sample-research-paper.pdf";
const ITEM = "compute";
const IMAGE_WIDTH = 1120; // pixels in the saved image: twice the width it is shown at
const ASPECT = 1.55; // width over height of the crop

test("crop the page that holds the saved answer", async ({ page }) => {
  if (!OUT) throw new Error("Set CROP_OUT to the project folder to write into.");
  const saved = JSON.parse(readFileSync(join(OUT, "src/lib/saved-results.json"), "utf8")).entries[FILE];
  const answer = saved.review.answers.find((a: { itemId: string }) => a.itemId === ITEM);
  expect(answer.status).toBe("found");
  // The first quote, which is the one the home page shows. (The answer can hold more quotes, and the
  // viewer highlights all of them.)
  const quote: { text: string; page: number } = answer.quotes[0];
  const question: string = saved.items.find((i: { id: string }) => i.id === ITEM).question;

  await page.goto("/");
  await page.locator('section[aria-labelledby="hero-title"]').getByRole("button", { name: "Try a research paper" }).click();
  await page.locator("[data-ledger-row]:visible", { hasText: question }).first().click();
  const pageEl = page.locator(`[data-page="${quote.page}"]`);
  await expect(pageEl.locator(`[data-hl-item="${ITEM}"]`).first()).toBeAttached({ timeout: 30_000 });
  await expect.poll(() => pageEl.locator("canvas").evaluate((c) => (c as HTMLCanvasElement).width), { timeout: 30_000 }).toBeGreaterThan(1000);
  await page.waitForTimeout(1500); // let the page finish drawing

  // Where that one quote sits, worked out the way the viewer does it: its range in the page text, mapped to
  // the PDF's text items, which are measured in the real text layer below.
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(join(OUT, "samples", FILE))));
  const content = await (await pdf.getPage(quote.page)).getTextContent();
  const items = content.items.filter((it): it is Extract<typeof it, { str: string }> => "str" in it);
  const placed = (locateQuote(saved.pages, quote.text) ?? []).filter((r) => r.page === quote.page);
  expect(placed.length).toBeGreaterThan(0);
  const segments = placed.flatMap((r) => rangeToItems(items, r.start, r.end));

  const result = await pageEl.evaluate(
    (el, args) => {
      const canvas = el.querySelector("canvas") as HTMLCanvasElement;
      const origin = el.getBoundingClientRect();
      // The boxes for this one quote, measured from the text layer exactly as the viewer measures them
      // (a range over the characters of each text item). The boxes on one line are joined into one.
      const layer = el.querySelector(".pdf-text-layer") as HTMLElement;
      const divs = [...layer.querySelectorAll("span[role=presentation], div[role=presentation]")];
      // pdf.js leaves out an element for an item that is only white space, so line the items up with the
      // elements by their text, and stop if they do not line up exactly: a wrong highlight is worse than none.
      const elementOf: (Element | null)[] = [];
      let at = 0;
      for (const str of args.strs) {
        if (at < divs.length && divs[at].textContent === str) elementOf.push(divs[at++]);
        else if (str.trim() === "") elementOf.push(null);
        else throw new Error(`text item ${JSON.stringify(str)} does not line up with the text layer`);
      }
      if (at !== divs.length) throw new Error(`the text layer has ${divs.length - at} elements the PDF items do not account for`);
      const layerOrigin = layer.getBoundingClientRect();
      const pieces: { left: number; top: number; right: number; bottom: number }[] = [];
      for (const seg of args.segments) {
        const node = elementOf[seg.index]?.firstChild;
        if (!node || node.nodeType !== Node.TEXT_NODE) continue;
        const range = document.createRange();
        const len = node.textContent!.length;
        range.setStart(node, Math.min(seg.from, len));
        range.setEnd(node, Math.min(seg.to, len));
        for (const r of range.getClientRects()) {
          if (r.width === 0 || r.height === 0) continue;
          pieces.push({ left: r.left - layerOrigin.left, top: r.top - layerOrigin.top, right: r.right - layerOrigin.left, bottom: r.bottom - layerOrigin.top });
        }
      }
      pieces.sort((a, b) => a.top - b.top || a.left - b.left);
      const boxes: typeof pieces = [];
      for (const p of pieces) {
        const last = boxes[boxes.length - 1];
        if (last && Math.abs(last.top - p.top) < 3 && Math.abs(last.bottom - p.bottom) < 3) {
          last.left = Math.min(last.left, p.left);
          last.right = Math.max(last.right, p.right);
        } else boxes.push({ ...p });
      }
      const minL = Math.min(...boxes.map((b) => b.left));
      const maxR = Math.max(...boxes.map((b) => b.right));
      const minT = Math.min(...boxes.map((b) => b.top));
      const maxB = Math.max(...boxes.map((b) => b.bottom));
      // a crop around the quote: a little wider than its lines, and as tall as the aspect asks for
      // (a little more on the left than the right: a second column starts just past the right edge of the
      // text, and none of it should show)
      const padL = origin.width * 0.035;
      const padR = origin.width * 0.012;
      const cw = Math.min(origin.width, maxR - minL + padL + padR);
      const cx = Math.max(0, Math.min(origin.width - cw, minL - padL));
      const ch = Math.min(origin.height, cw / args.aspect);
      const cy = Math.max(0, Math.min(origin.height - ch, (minT + maxB) / 2 - ch / 2));
      const scale = canvas.width / origin.width;
      const outW = args.width;
      const outH = Math.round((outW * ch) / cw);
      const out = document.createElement("canvas");
      out.width = outW;
      out.height = outH;
      const ctx = out.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(canvas, cx * scale, cy * scale, cw * scale, ch * scale, 0, 0, outW, outH);
      return {
        dataUrl: out.toDataURL("image/webp", 0.9),
        width: outW,
        height: outH,
        pageWidth: origin.width,
        rects: boxes.map((b) => ({ x: (b.left - 1 - cx) / cw, y: (b.top - cy) / ch, w: (b.right - b.left + 2) / cw, h: (b.bottom - b.top) / ch })),
      };
    },
    { aspect: ASPECT, width: IMAGE_WIDTH, segments, strs: items.map((it) => it.str) },
  );

  const bytes = Buffer.from(result.dataUrl.split(",")[1], "base64");
  const imagePath = join(OUT, "public/home-paper-page.webp");
  mkdirSync(dirname(imagePath), { recursive: true });
  writeFileSync(imagePath, bytes);
  const round = (n: number) => Math.round(n * 10000) / 10000;
  writeFileSync(
    join(OUT, "src/lib/home-crop.json"),
    JSON.stringify(
      {
        note: "Made by scripts/crop/make-home-crop.spec.ts from the real PDF page and the saved, verified answer. Not edited by hand.",
        file: FILE,
        itemId: ITEM,
        page: quote.page,
        quote: quote.text,
        image: "/home-paper-page.webp",
        width: result.width,
        height: result.height,
        rects: result.rects.map((r) => ({ x: round(r.x), y: round(r.y), w: round(r.w), h: round(r.h) })),
      },
      null,
      1,
    ) + "\n",
  );
  console.log(`CROP wrote ${bytes.length} bytes, ${result.width}x${result.height}, ${result.rects.length} highlight boxes on page ${quote.page}`);
});
