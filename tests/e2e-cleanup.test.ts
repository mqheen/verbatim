import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { deleteTestUsers, readLedger } from "../e2e/cleanup";
import { isTestUserEmail, ledgerPath } from "../e2e/test-user";

// The clean-up after e2e runs may only ever remove throwaway test accounts.

test("only the test addresses count as test accounts", () => {
  for (const ok of ["e2e-4457e79c54e1@example.test", "e2e-rls-0a1b2c3d@example.test", "e2e-a@example.test"]) assert.equal(isTestUserEmail(ok), true, ok);
  for (const no of [
    "maheen@gmail.com",
    "e2e-4457e79c54e1@example.test.evil.com",
    "xe2e-4457e79c54e1@example.test",
    "e2e-4457e79c54e1@example.test\n",
    "e2e-@example.test",
    "E2E-ABC@example.test",
    "e2e-abc@EXAMPLE.test",
    "e2e-abc@example.com",
    "someone-e2e-abc@example.test",
    "",
    null,
    undefined,
  ]) assert.equal(isTestUserEmail(no as string), false, String(no));
});

test("it refuses to delete an account that is not a test account, before it touches anything", async () => {
  const result = await deleteTestUsers([{ id: "00000000-0000-0000-0000-000000000000", email: "a.real.person@gmail.com", created_at: "2026-01-01T00:00:00Z" }]);
  assert.equal(result.deleted, 0);
  assert.equal(result.failed.length, 1);
  assert.match(result.failed[0], /not a test address, left alone/);
});

test("the ledger is read line by line, and damaged lines are skipped", () => {
  const dir = mkdtempSync(join(tmpdir(), "verbatim-ledger-test-"));
  const file = join(dir, "ledger.jsonl");
  writeFileSync(file, [JSON.stringify({ id: "a", email: "e2e-1@example.test" }), "not json", JSON.stringify({ id: 5 }), "", JSON.stringify({ id: "b", email: "e2e-2@example.test" })].join("\n") + "\n");
  assert.deepEqual(readLedger(file), [
    { id: "a", email: "e2e-1@example.test" },
    { id: "b", email: "e2e-2@example.test" },
  ]);
  assert.deepEqual(readLedger(join(dir, "missing.jsonl")), []);
});

test("the ledger lives in the system temp folder unless told otherwise", () => {
  assert.equal(ledgerPath({}), join(tmpdir(), "verbatim-e2e-created-users.jsonl"));
  assert.equal(ledgerPath({ E2E_USERS_LEDGER: "/somewhere/else.jsonl" }), "/somewhere/else.jsonl");
});
