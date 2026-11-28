import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { GET } from "../src/app/api/samples/[name]/route";
import { findSample, SAMPLES, sampleUrl } from "../src/lib/samples";
import { getTemplate } from "../src/lib/templates";

function get(name: string) {
  return GET(new Request("http://localhost/api/samples/x"), { params: Promise.resolve({ name }) });
}

test("every listed sample exists on disk", () => {
  for (const s of SAMPLES) assert.ok(existsSync(`samples/${s.file}`), s.file);
});

test("each sample has a button label and an existing checklist template", () => {
  assert.deepEqual(
    SAMPLES.map((s) => s.label),
    ["Try a contract", "Try a privacy policy"],
  );
  for (const s of SAMPLES) assert.ok(getTemplate(s.template), `${s.file} -> ${s.template}`);
});

test("findSample only accepts exact listed names", () => {
  assert.equal(findSample("sample-privacy-policy.pdf")?.file, "sample-privacy-policy.pdf");
  for (const bad of ["", "../package.json", "..%2Fpackage.json", "samples/sample-privacy-policy.pdf", "SAMPLE-PRIVACY-POLICY.PDF", "sample-privacy-policy.pdf/", ".env.local"]) {
    assert.equal(findSample(bad), undefined, bad);
  }
});

test("serves a listed sample as a PDF", async () => {
  const res = await get(SAMPLES[0].file);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "application/pdf");
  const bytes = new Uint8Array(await res.arrayBuffer());
  assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), "%PDF-");
});

test("refuses anything that is not a listed sample", async () => {
  for (const bad of ["../package.json", "../.env.local", "/etc/passwd", "nope.pdf"]) {
    const res = await get(bad);
    assert.equal(res.status, 404, bad);
  }
});

test("sample URLs point at the samples route", () => {
  assert.equal(sampleUrl(SAMPLES[0]), "/api/samples/sample-services-agreement.pdf");
});
