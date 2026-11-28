import { test } from "node:test";
import assert from "node:assert/strict";
import { isTypingTarget, SHORTCUTS } from "../src/lib/shortcuts";

test("typing in a field never triggers shortcuts", () => {
  assert.equal(isTypingTarget({ tagName: "INPUT" } as unknown as EventTarget), true);
  assert.equal(isTypingTarget({ tagName: "TEXTAREA" } as unknown as EventTarget), true);
  assert.equal(isTypingTarget({ tagName: "SELECT" } as unknown as EventTarget), true);
  assert.equal(isTypingTarget({ tagName: "DIV", isContentEditable: true } as unknown as EventTarget), true);
  assert.equal(isTypingTarget({ tagName: "BUTTON" } as unknown as EventTarget), false);
  assert.equal(isTypingTarget(null), false);
});

test("every shortcut has keys and a description", () => {
  for (const s of SHORTCUTS) {
    assert.ok(s.keys.length > 0 && s.action.length > 0);
    assert.ok(!s.action.includes("—"), "no em dashes in user-facing text");
  }
});
