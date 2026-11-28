import { test } from "node:test";
import assert from "node:assert/strict";
import { cloneTemplate, slug } from "../src/lib/checklist-edit";
import { TEMPLATES } from "../src/lib/templates";

test("slug makes a valid, unique id", () => {
  assert.equal(slug("Is there a non-compete?", new Set()), "is_there_a_non_compete");
  assert.equal(slug("Rent?", new Set(["rent"])), "rent_2");
  assert.equal(slug("Rent?", new Set(["rent", "rent_2"])), "rent_3");
  assert.equal(slug("???", new Set()), "item");
  assert.match(slug("A".repeat(80), new Set()), /^[a-z0-9_]{1,40}$/);
});

test("cloneTemplate copies so edits never change the template", () => {
  const c = cloneTemplate("privacy");
  c.items[0].question = "changed";
  assert.notEqual(TEMPLATES.find((t) => t.id === "privacy")!.items[0].question, "changed");
  assert.equal(cloneTemplate("nope").id, TEMPLATES[0].id);
});
