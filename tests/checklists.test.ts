import { test } from "node:test";
import assert from "node:assert/strict";
import { asCustom, decodeShare, encodeShare, exportChecklist, insertAt, MAX_ITEMS, moveItem, parseChecklist, parseChecklistJson, parseSaved, removeSaved, setGuidance, upsertSaved } from "../src/lib/checklist-io";
import { checklistMismatch, guessDocType } from "../src/lib/doc-type";
import { TEMPLATES } from "../src/lib/templates";
import type { Checklist } from "../src/lib/types";

const c: Checklist = {
  id: "custom",
  name: "Café terms",
  description: "d",
  items: [
    { id: "a", question: "Is there a fee?" },
    { id: "b", question: "Who pays, and when?", guidance: "Look for dates" },
    { id: "c", question: "Can it be cancelled?" },
  ],
};

test("every built-in template passes the shared schema", () => {
  for (const t of TEMPLATES) assert.ok(parseChecklist(t).ok, t.name);
});

test("invalid checklists are rejected with a plain reason", () => {
  assert.equal(parseChecklist(null).ok, false);
  assert.equal(parseChecklist({ ...c, items: [] }).ok, false);
  assert.equal(parseChecklist({ ...c, items: [{ id: "Bad Id", question: "Is this fine?" }] }).ok, false);
  assert.equal(parseChecklist({ ...c, items: [{ id: "a", question: "ok" }] }).ok, false);
  const dup = parseChecklist({ ...c, items: [c.items[0], c.items[0]] });
  assert.deepEqual(dup, { ok: false, error: "Question ids must be unique." });
  const tooMany = Array.from({ length: MAX_ITEMS + 1 }, (_, i) => ({ id: `q${i}`, question: `Question number ${i}?` }));
  assert.equal(parseChecklist({ ...c, items: tooMany }).ok, false);
});

test("export then import gives the same questions, as a custom checklist", () => {
  const back = parseChecklistJson(exportChecklist({ ...c, id: "contracts" }));
  assert.ok(back.ok);
  if (back.ok) {
    assert.equal(back.checklist.id, "custom");
    assert.deepEqual(back.checklist.items, c.items);
  }
  assert.equal(parseChecklistJson("{nope").ok, false);
});

test("share links round trip, including non-ASCII text", () => {
  const link = encodeShare(c);
  assert.ok(link.startsWith("#c="));
  const r = decodeShare(link);
  assert.ok(r && r.ok);
  if (r && r.ok) assert.deepEqual(r.checklist, asCustom(c));
});

test("share links that are not trustworthy are rejected, and other hashes are ignored", () => {
  assert.equal(decodeShare("#something-else"), null);
  assert.equal(decodeShare("#c=")?.ok, false);
  assert.equal(decodeShare("#c=!!!not-base64")?.ok, false);
  assert.equal(decodeShare("#c=" + "A".repeat(30000))?.ok, false);
  const bad = "#c=" + Buffer.from(JSON.stringify({ id: "x", name: "n", items: [{ id: "a", question: "x" }] })).toString("base64url");
  assert.equal(decodeShare(bad)?.ok, false);
});

test("moving, restoring and guidance edits do not change the input", () => {
  const items = ["a", "b", "c"];
  assert.deepEqual(moveItem(items, 0, 2), ["b", "c", "a"]);
  assert.deepEqual(moveItem(items, 2, 0), ["c", "a", "b"]);
  assert.deepEqual(moveItem(items, 1, 99), ["a", "c", "b"]);
  assert.equal(moveItem(items, 5, 0), items);
  assert.deepEqual(items, ["a", "b", "c"]);
  assert.deepEqual(insertAt(items, 1, "x"), ["a", "x", "b", "c"]);
  assert.deepEqual(insertAt(items, 99, "x"), ["a", "b", "c", "x"]);
  assert.equal(setGuidance(c.items, 0, "Hint")[0].guidance, "Hint");
  assert.equal("guidance" in setGuidance(c.items, 1, "   ")[1], false);
  assert.equal(c.items[1].guidance, "Look for dates");
});

test("saved checklists: bad entries are dropped, same name replaces, newest first", () => {
  assert.deepEqual(parseSaved("nope"), []);
  assert.equal(parseSaved([c, { junk: true }, null]).length, 1);
  let list = upsertSaved([], c);
  list = upsertSaved(list, { ...c, name: "Other" });
  list = upsertSaved(list, { ...c, name: "café terms", description: "new" });
  assert.deepEqual(list.map((x) => x.name), ["café terms", "Other"]);
  assert.deepEqual(removeSaved(list, "Other").map((x) => x.name), ["café terms"]);
});

test("document type guess and the mismatch hint", () => {
  const privacy = ["Privacy Policy. We collect personal information and use cookies. We share data with third parties. Your rights include opt out."];
  assert.equal(guessDocType(privacy), "privacy");
  assert.equal(guessDocType(["Hello world."]), null);
  const m = checklistMismatch("contracts", "privacy", "policy.pdf");
  assert.ok(m && m.message.includes("looks like a privacy policy") && !m.message.includes("—"));
  assert.equal(checklistMismatch("contracts", "contracts", "x.pdf"), null);
  assert.equal(checklistMismatch("custom", "privacy", "x.pdf"), null);
  assert.equal(checklistMismatch("contracts", null, "x.pdf"), null);
});
