import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pdfToPages } from "../src/lib/pdf";
import { reviewDocument } from "../src/lib/review";
import { getTemplate } from "../src/lib/templates";
import { buildUserPrompt, parseModelJson, type ModelClient } from "../src/lib/model";
import type { Checklist, DocumentText, ModelAnswer } from "../src/lib/types";

// A stand-in for Claude that returns scripted answers, so the pipeline can be
// tested without an API key. One answer has a made-up quote on purpose.
class ScriptedClient implements ModelClient {
  readonly model = "scripted-test-model";
  lastPrompt = "";
  constructor(private answers: ModelAnswer[]) {}
  async review(doc: DocumentText, checklist: Checklist) {
    this.lastPrompt = buildUserPrompt(doc, checklist);
    return { answers: this.answers, inputTokens: 1000, outputTokens: 200 };
  }
}

async function loadSample(name: string): Promise<DocumentText> {
  const data = new Uint8Array(readFileSync(join(process.cwd(), "samples", name)));
  return { name, pages: await pdfToPages(data) };
}

test("end to end on a real PDF: real quotes pass, invented quotes are dropped", async () => {
  const doc = await loadSample("sample-services-agreement.pdf");
  const checklist = getTemplate("contracts")!;

  const client = new ScriptedClient([
    {
      item_id: "governing_law",
      status: "found",
      quotes: ["governed by and construed in accordance with the laws of the State of New York"],
      explanation: "New York law.",
    },
    {
      item_id: "renewal_notice",
      status: "found",
      // The PDF has a line break inside this passage and says "ninety (90)".
      quotes: ["written notice of non-renewal at least ninety (90) days before the end of the then-current term"],
      explanation: "90 days.",
    },
    {
      item_id: "termination_convenience",
      status: "found",
      // Curly apostrophe in the PDF, straight one here.
      quotes: ["Either party may terminate this Agreement for convenience upon sixty (60) days' prior written notice"],
      explanation: "Yes, with 60 days notice.",
    },
    {
      item_id: "liability_cap",
      status: "found",
      // Invented: the PDF says twelve (12) months, not twenty-four.
      quotes: ["exceed the total fees paid by Customer to Provider in the twenty-four (24) months"],
      explanation: "Capped at 24 months of fees.",
    },
    { item_id: "non_compete", status: "not_found", quotes: [], explanation: "No non-compete." },
    { item_id: "made_up_id", status: "found", quotes: ["anything"], explanation: "Should be ignored." },
  ]);

  const review = await reviewDocument(doc, checklist, client);
  const get = (id: string) => review.answers.find((a) => a.itemId === id)!;

  assert.equal(review.pageCount, 2);
  assert.equal(review.answers.length, checklist.items.length, "one answer per checklist item");

  assert.equal(get("governing_law").status, "found");
  assert.equal(get("governing_law").quotes[0].page, 2);
  assert.equal(get("renewal_notice").status, "found");
  assert.equal(get("renewal_notice").quotes[0].page, 1);
  assert.equal(get("termination_convenience").status, "found");

  assert.equal(get("liability_cap").status, "unsupported", "made-up quote must not count");
  assert.equal(get("liability_cap").droppedQuotes.length, 1);

  assert.equal(get("non_compete").status, "not_found");
  assert.equal(get("insurance").status, "not_found", "items the model skipped default to not_found");

  assert.match(client.lastPrompt, /\[\[Page 2\]\]/);
  assert.equal(review.usage.costUsd, null, "unknown model has no price");
});

test("parseModelJson accepts valid output and rejects broken output", () => {
  const ok = parseModelJson(
    JSON.stringify({ answers: [{ item_id: "x", status: "FOUND", quotes: ["a b c d e f"], explanation: "y" }] }),
  );
  assert.equal(ok[0].status, "found", "enum casing is normalized");
  assert.throws(() => parseModelJson('{"answers": [{"item_id": "x"}]}'));
  assert.throws(() => parseModelJson("not json"));
});

test("scanned or empty PDFs give a clear error", async () => {
  await assert.rejects(
    reviewDocument({ name: "scan.pdf", pages: ["", "  "] }, getTemplate("leases")!, new ScriptedClient([])),
    /no extractable text/,
  );
});
