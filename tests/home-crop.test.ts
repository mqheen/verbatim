import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import crop from "../src/lib/home-crop.json";
import { SAVED } from "../src/lib/saved-results";
import { DocumentIndex } from "../src/lib/verify";

// The picture in the home page hero must be the saved review's answer and nothing else.

const entry = SAVED.entries[crop.file];
const answer = entry.review.answers.find((a) => a.itemId === crop.itemId)!;

test("the hero picture shows the saved review's first quote, on the page the check found it on", () => {
  assert.equal(answer.status, "found");
  assert.equal(crop.quote, answer.quotes[0].text);
  assert.equal(crop.page, answer.quotes[0].page);
  // the quote check agrees, with the same page number
  assert.deepEqual(new DocumentIndex(entry.pages).check(crop.quote), { ok: true, page: crop.page });
  assert.equal(crop.file, "sample-research-paper.pdf");
});

test("the highlight boxes are inside the picture, in order, one to a line", () => {
  assert.ok(crop.rects.length >= 1 && crop.rects.length <= 6);
  for (const r of crop.rects) {
    assert.ok(r.x >= 0 && r.y >= 0 && r.w > 0 && r.h > 0, JSON.stringify(r));
    assert.ok(r.x + r.w <= 1 + 1e-6 && r.y + r.h <= 1 + 1e-6, `inside the picture: ${JSON.stringify(r)}`);
  }
  const tops = crop.rects.map((r) => r.y);
  assert.deepEqual([...tops].sort((a, b) => a - b), tops, "top to bottom");
});

// The pixel size of a WebP, read from its header, so the page can reserve the right space.
function webpSize(buf: Buffer): { width: number; height: number } {
  assert.equal(buf.toString("ascii", 0, 4), "RIFF");
  assert.equal(buf.toString("ascii", 8, 12), "WEBP");
  const kind = buf.toString("ascii", 12, 16);
  if (kind === "VP8 ") return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  if (kind === "VP8L") {
    const b = buf.readUInt32LE(21);
    return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
  }
  assert.equal(kind, "VP8X");
  return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
}

test("the picture is a small WebP whose size matches the width and height the page reserves for it", () => {
  const path = `public${crop.image}`;
  assert.ok(existsSync(path), path);
  const bytes = readFileSync(path);
  assert.ok(bytes.length < 160_000, `it is ${bytes.length} bytes; keep it small`);
  assert.deepEqual(webpSize(bytes), { width: crop.width, height: crop.height });
});
