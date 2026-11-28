import assert from "node:assert/strict";
import { test } from "node:test";
import { placeNotes } from "../src/lib/margin-notes";

test("notes that already fit stay where they are", () => {
  const t = placeNotes([{ id: "a", y: 10, height: 20 }, { id: "b", y: 100, height: 20 }], 0, 500);
  assert.equal(t.get("a"), 10);
  assert.equal(t.get("b"), 100);
});

test("overlapping notes are pushed down and keep their order", () => {
  const t = placeNotes([{ id: "a", y: 10, height: 40 }, { id: "b", y: 20, height: 40 }, { id: "c", y: 25, height: 40 }], 0, 500, 8);
  assert.equal(t.get("a"), 10);
  assert.equal(t.get("b"), 58);
  assert.equal(t.get("c"), 106);
});

test("a stack that runs past the bottom is pulled back up, without overlap", () => {
  const notes = [0, 1, 2, 3].map((i) => ({ id: "n" + i, y: 190, height: 40 }));
  const t = placeNotes(notes, 0, 200, 8);
  const tops = notes.map((n) => t.get(n.id)!);
  for (let i = 1; i < tops.length; i++) assert.ok(tops[i] >= tops[i - 1] + 40 + 8 - 1e-9);
  assert.ok(tops[3] + 40 <= 200 + 1e-9);
  assert.ok(tops[0] >= 0);
});

test("empty input gives an empty result", () => {
  assert.equal(placeNotes([], 0, 100).size, 0);
});
