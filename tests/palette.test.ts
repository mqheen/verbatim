import assert from "node:assert/strict";
import { test } from "node:test";
import { fuzzyScore, rankBy } from "../src/lib/fuzzy";
import { loupeSource } from "../src/lib/loupe";
import type { ReplayFrame, ReplayStep } from "../src/lib/replay";
import { stepFrame, timelineMarks } from "../src/lib/replay-timeline";

test("every typed word must match", () => {
  assert.equal(fuzzyScore("renew auto", "Go to 3. Does the contract renew automatically"), fuzzyScore("auto renew", "Go to 3. Does the contract renew automatically"));
  assert.equal(fuzzyScore("zebra", "Go to 3. Does the contract renew"), null);
  assert.equal(fuzzyScore("", "anything"), 0);
});

test("substrings beat scattered letters, and word starts beat mid-word", () => {
  const sub = fuzzyScore("thrown", "Filter: thrown out")!;
  const letters = fuzzyScore("thrown", "the horse is rowing now")!;
  assert.ok(sub < letters);
  assert.ok(fuzzyScore("out", "Filter: thrown out")! < fuzzyScore("out", "Filter: about")!);
});

test("rankBy orders by score, keeps input order for ties, and returns all for an empty query", () => {
  const items = ["Export CSV", "Export JSON", "Toggle theme", "Filter: thrown out"];
  assert.deepEqual(rankBy(items, "export", (s) => s), ["Export CSV", "Export JSON"]);
  assert.equal(rankBy(items, "", (s) => s).length, 4);
  assert.equal(rankBy(items, "thr", (s) => s)[0], "Filter: thrown out");
  assert.equal(rankBy(items, "q", (s) => s, 1).length <= 1, true);
});

const steps = [
  { outcome: { kind: "kept", page: 1, line: 0, start: 0, end: 1 } },
  { outcome: { kind: "thrown", reason: "not_in_document" } },
] as unknown as ReplayStep[];
const frames: ReplayFrame[] = [
  { kind: "quote", step: 0 },
  { kind: "verdict", step: 0 },
  { kind: "quote", step: 1 },
  { kind: "page", step: 1, page: 1, purpose: "search" },
  { kind: "verdict", step: 1 },
] as unknown as ReplayFrame[];

test("timeline marks sit on each step's verdict frame", () => {
  assert.deepEqual(timelineMarks(steps, frames), [
    { step: 0, frame: 1, kept: true },
    { step: 1, frame: 4, kept: false },
  ]);
});

test("stepping lands on verdict frames, and back from the first goes to the start", () => {
  assert.equal(stepFrame(frames, -1, 1), 1);
  assert.equal(stepFrame(frames, 1, 1), 4);
  assert.equal(stepFrame(frames, 4, 1), 4);
  assert.equal(stepFrame(frames, 4, -1), 1);
  assert.equal(stepFrame(frames, 3, -1), 1);
  assert.equal(stepFrame(frames, 1, -1), -1);
});

test("the loupe reads a region around the pointer and never leaves the canvas", () => {
  const css = { width: 500, height: 700 };
  const px = { width: 1000, height: 1400 };
  const mid = loupeSource({ x: 250, y: 350 }, css, px, 140, 2);
  assert.deepEqual(mid, { sx: 430, sy: 630, sw: 140, sh: 140 });
  const corner = loupeSource({ x: 0, y: 0 }, css, px, 140, 2);
  assert.equal(corner.sx, 0);
  assert.equal(corner.sy, 0);
  const far = loupeSource({ x: 500, y: 700 }, css, px, 140, 2);
  assert.equal(far.sx + far.sw, 1000);
  assert.equal(far.sy + far.sh, 1400);
});
