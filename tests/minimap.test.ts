import assert from "node:assert/strict";
import { test } from "node:test";
import type { HighlightSet } from "../src/lib/highlights";
import { markPositions, nearestMark, spreadMarkers, scrollTopAfterDrag, scrollTopForCenter, viewWindow } from "../src/lib/minimap";
import { formatMs, stageTimings } from "../src/lib/stage-timings";

const set: HighlightSet = {
  placed: [
    { key: "a:0", itemId: "a", number: 1, quoteIndex: 0, ranges: [{ page: 1, start: 50, end: 60 }] },
    { key: "b:0", itemId: "b", number: 2, quoteIndex: 0, ranges: [{ page: 2, start: 0, end: 10 }] },
  ],
  unplaced: [],
};

test("marks are placed along the whole document, in order", () => {
  const m = markPositions(set, ["x".repeat(100), "y".repeat(100)]);
  assert.deepEqual(m.map((x) => x.itemId), ["a", "b"]);
  assert.equal(m[0].y, 0.25);
  assert.equal(m[1].y, 0.5);
});

test("page heights weight the positions", () => {
  const m = markPositions(set, ["x".repeat(100), "y".repeat(100)], [3, 1]);
  assert.equal(m[1].y, 0.75);
});

test("the view window is clamped to the strip", () => {
  assert.deepEqual(viewWindow(0, 500, 2000), { top: 0, size: 0.25 });
  assert.deepEqual(viewWindow(1500, 500, 2000), { top: 0.75, size: 0.25 });
  assert.deepEqual(viewWindow(5000, 500, 2000), { top: 0.75, size: 0.25 });
  assert.deepEqual(viewWindow(0, 500, 0), { top: 0, size: 1 });
});

test("clicking the strip centres the window and never scrolls past the ends", () => {
  assert.equal(scrollTopForCenter(0.5, 500, 2000), 750);
  assert.equal(scrollTopForCenter(0, 500, 2000), 0);
  assert.equal(scrollTopForCenter(1, 500, 2000), 1500);
});

test("dragging the window moves the scroll position by the same fraction", () => {
  assert.equal(scrollTopAfterDrag(100, 0.1, 500, 2000), 300);
  assert.equal(scrollTopAfterDrag(100, -0.5, 500, 2000), 0);
  assert.equal(scrollTopAfterDrag(1400, 0.5, 500, 2000), 1500);
});

test("nearestMark finds the closest tick within the tolerance", () => {
  const marks = markPositions(set, ["x".repeat(100), "y".repeat(100)]);
  assert.equal(nearestMark(marks, 0.27, 0.05)?.itemId, "a");
  assert.equal(nearestMark(marks, 0.9, 0.05), null);
});

test("stage timings are differences between real event times", () => {
  const t = stageTimings(100, [
    { stage: "extracting", t: 100 },
    { stage: "waiting", t: 400 },
    { stage: "checking", t: 12400 },
    { stage: "done", t: 12430 },
  ]);
  assert.deepEqual(t, { extractMs: 300, modelMs: 12000, checkMs: 30, totalMs: 12330 });
});

test("a stage that never reported has no number", () => {
  const t = stageTimings(0, [{ stage: "waiting", t: 50 }]);
  assert.equal(t.modelMs, null);
  assert.equal(t.checkMs, null);
  assert.equal(t.totalMs, null);
  assert.equal(formatMs(null), "n/a");
  assert.equal(formatMs(30), "30 ms");
  assert.equal(formatMs(12000), "12.0 s");
});

test("overlapping margin markers are pushed down, never up", () => {
  assert.deepEqual(spreadMarkers([10, 14, 60], 22), [10, 32, 60]);
  assert.deepEqual(spreadMarkers([], 22), []);
});
