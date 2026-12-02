import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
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
    ["Try a research paper", "Try a contract", "Try a privacy policy"],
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
  assert.equal(sampleUrl(SAMPLES[0]), "/api/samples/sample-research-paper.pdf");
  assert.equal(sampleUrl(findSample("sample-services-agreement.pdf")!), "/api/samples/sample-services-agreement.pdf");
});

test("the research paper is a listed sample, so demo mode and signed-out visitors can review it by name", () => {
  const paper = findSample("sample-research-paper.pdf");
  assert.equal(paper?.template, "ml_papers");
  assert.equal(paper?.label, "Try a research paper");
});

test("the real paper carries its credit, and the fictional samples carry none", () => {
  const c = findSample("sample-research-paper.pdf")?.credit;
  assert.ok(c);
  assert.equal(c.license, "CC BY 4.0");
  assert.equal(c.licenseUrl, "https://creativecommons.org/licenses/by/4.0/");
  assert.match(c.url, /^https:\/\/arxiv\.org\/abs\/2611\.41215$/);
  assert.match(c.title, /Structure-Aligned Tokenization/);
  assert.match(c.authors, /Kang/);
  assert.equal(findSample("sample-services-agreement.pdf")?.credit, undefined);
  assert.equal(findSample("sample-privacy-policy.pdf")?.credit, undefined);
  // the credit is also written down next to the PDF
  const credits = readFileSync("samples/CREDITS.md", "utf8");
  for (const needle of [c.title, c.url, c.licenseUrl, "Hyeonseok Kang"]) assert.ok(credits.includes(needle), needle);
});

test("the contracts checklist is what the evaluation was run with: 12 questions with these ids", () => {
  assert.deepEqual(
    getTemplate("contracts")!.items.map((i) => i.id),
    ["governing_law", "expiration", "renewal", "renewal_notice", "termination_convenience", "non_compete", "exclusivity", "anti_assignment", "liability_cap", "ip_assignment", "audit_rights", "insurance"],
  );
});

test("the research paper checklist screens for data, code, validation, evaluation, compute and limits", () => {
  const ids = getTemplate("ml_papers")!.items.map((i) => i.id);
  for (const id of ["dataset", "data_available", "code_available", "split_unit", "preprocessing_before_split", "cross_validation", "external_validation", "evaluation", "variability", "compute", "limitations"]) assert.ok(ids.includes(id), id);
  assert.equal(new Set(ids).size, ids.length, "ids are unique");
});
