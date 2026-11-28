import assert from "node:assert/strict";
import { test } from "node:test";
import { safeNext, testAuthAllowed } from "../src/lib/auth-safety";

test("safeNext only allows a path on this site", () => {
  assert.equal(safeNext("/history"), "/history");
  assert.equal(safeNext("/history/abc?x=1#top"), "/history/abc?x=1#top");
  assert.equal(safeNext(null), "/");
  assert.equal(safeNext(""), "/");
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "evil", "/\u0000x", "http://localhost:3000/x"]) assert.equal(safeNext(bad), "/", bad);
});

test("the test-only login needs an explicit switch", () => {
  assert.equal(testAuthAllowed({}), false);
  assert.equal(testAuthAllowed({ VERBATIM_E2E_AUTH: "0" }), false);
  assert.equal(testAuthAllowed({ VERBATIM_E2E_AUTH: "1" }), true);
  assert.equal(testAuthAllowed({ VERBATIM_E2E_AUTH: "1", NODE_ENV: "development" }), true);
});

test("the test-only login can never run on Vercel or in a production build", () => {
  assert.equal(testAuthAllowed({ VERBATIM_E2E_AUTH: "1", NODE_ENV: "production" }), false);
  assert.equal(testAuthAllowed({ VERBATIM_E2E_AUTH: "1", VERCEL: "1" }), false);
  assert.equal(testAuthAllowed({ VERBATIM_E2E_AUTH: "1", VERCEL_ENV: "production" }), false);
  assert.equal(testAuthAllowed({ VERBATIM_E2E_AUTH: "1", VERCEL_ENV: "preview" }), false);
  assert.equal(testAuthAllowed({ VERBATIM_E2E_AUTH: "1", VERCEL_URL: "x.vercel.app" }), false);
});
