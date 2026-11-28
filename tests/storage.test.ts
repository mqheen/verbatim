import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { readJson, readString, writeJson, writeString } from "../src/lib/storage";

const g = globalThis as unknown as { window?: unknown };

afterEach(() => {
  delete g.window;
});

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

test("works without a window (server)", () => {
  assert.equal(readString("x"), null);
  writeString("x", "1"); // no throw
});

test("reads and writes when storage works", () => {
  g.window = { localStorage: memoryStorage(), sessionStorage: memoryStorage() };
  writeString("a", "1");
  assert.equal(readString("a"), "1");
  writeString("a", null);
  assert.equal(readString("a"), null);
  writeJson("j", { n: 2 }, "session");
  assert.deepEqual(readJson("j", (v) => v as { n: number }, "session"), { n: 2 });
  assert.equal(readJson("j", (v) => v as { n: number }, "local"), null);
});

test("never throws when storage is blocked", () => {
  const blocked = {
    get localStorage(): Storage {
      throw new Error("SecurityError");
    },
    get sessionStorage(): Storage {
      throw new Error("SecurityError");
    },
  };
  g.window = blocked;
  assert.equal(readString("a"), null);
  writeString("a", "1");
  writeJson("a", { x: 1 });

  const throwing = memoryStorage();
  throwing.setItem = () => {
    throw new Error("QuotaExceededError");
  };
  throwing.getItem = () => {
    throw new Error("SecurityError");
  };
  g.window = { localStorage: throwing, sessionStorage: throwing };
  assert.equal(readString("a"), null);
  writeString("a", "1");
});

test("invalid JSON or a failed parse reads as null", () => {
  g.window = { localStorage: memoryStorage(), sessionStorage: memoryStorage() };
  writeString("bad", "{not json");
  assert.equal(readJson("bad", (v) => v), null);
  writeJson("n", 5);
  assert.equal(readJson("n", (v) => (typeof v === "string" ? v : null)), null);
});
