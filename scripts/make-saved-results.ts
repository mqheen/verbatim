// Runs the REAL model on the sample PDFs with their matching checklists and saves the results to
// src/lib/saved-results.json, which the app shows instantly for the sample buttons. This calls the
// Claude API and costs money, so it only runs when you ask it to.
//
//   npx tsx scripts/make-saved-results.ts --all                   ALL samples again (cap $0.25 in total)
//   npx tsx scripts/make-saved-results.ts --only sample-research-paper.pdf --cap 0.10
//   npx tsx scripts/make-saved-results.ts --only sample-research-paper.pdf --cap 0.10 --dry
//
// --only runs ONE sample and merges its entry into the existing file, leaving the other entries as
// they are. --dry prints the worst-case cost and makes no call at all.
//
// The cap is a hard one. Before the call, the script works out the largest cost it could have from
// the size of the document (counting its input cautiously) and the model's output price, and limits
// the model's output so the call cannot cost more than the cap. If that leaves too little room for an
// answer, it stops without calling. Reads ANTHROPIC_API_KEY (and REVIEW_MODEL) from .env.local.
import { existsSync, readFileSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { AnthropicClient } from "../src/lib/model";
import { pdfToPages } from "../src/lib/pdf";
import { costUsd } from "../src/lib/pricing";
import { reviewDocument } from "../src/lib/review";
import { findSample, SAMPLES } from "../src/lib/samples";
import { getTemplate } from "../src/lib/templates";

const OUT = "src/lib/saved-results.json";
const ALL_CAP_USD = 0.25;
const MIN_OUTPUT_TOKENS = 4000; // the earlier real runs used about 850 output tokens for 12 questions; below 4000 the answer might be cut off, so do not call

// The largest this one call could cost, and the output limit that keeps it under the cap.
export function planCall(model: string, chars: number, capUsd: number): { inputTokens: number; maxTokens: number; worstCaseUsd: number } | { error: string } {
  // Two characters a token is a ceiling, not a guess: the sample paper (chemical notation) came to
  // 2.04 characters a token, 28820 tokens for 58637 characters. Ordinary prose is nearer 4.
  const inputTokens = Math.ceil(chars / 2) + 2500;
  const inputCost = costUsd(model, inputTokens, 0);
  const perOutputToken = costUsd(model, 0, 1_000_000);
  if (inputCost === null || perOutputToken === null) return { error: `${model} has no price in src/lib/pricing.ts, so a cost cap cannot be enforced.` };
  const room = capUsd - inputCost;
  const allowed = Math.floor(room / (perOutputToken / 1_000_000));
  if (allowed < MIN_OUTPUT_TOKENS) return { error: `The input alone is estimated at $${inputCost.toFixed(4)}, which leaves room for only ${Math.max(allowed, 0)} output tokens under the $${capUsd} cap. Not calling.` };
  const maxTokens = Math.min(16000, allowed);
  return { inputTokens, maxTokens, worstCaseUsd: inputCost + maxTokens * (perOutputToken / 1_000_000) };
}

async function main() {
  const { values } = parseArgs({ options: { only: { type: "string" }, cap: { type: "string" }, dry: { type: "boolean", default: false }, all: { type: "boolean", default: false } } });
  process.loadEnvFile(".env.local");
  if (!process.env.ANTHROPIC_API_KEY && !values.dry) throw new Error("ANTHROPIC_API_KEY is not set in .env.local.");
  const model = process.env.REVIEW_MODEL || "claude-sonnet-5-5";

  if (values.only) {
    const sample = findSample(values.only);
    if (!sample) throw new Error(`"${values.only}" is not a listed sample.`);
    const cap = Number(values.cap ?? "");
    if (!Number.isFinite(cap) || cap <= 0) throw new Error("--only needs --cap <dollars>, for example --cap 0.10.");
    const template = getTemplate(sample.template);
    if (!template) throw new Error(`No template ${sample.template}`);
    const pages = await pdfToPages(new Uint8Array(await readFile(`samples/${sample.file}`)));
    const chars = pages.reduce((n, p) => n + p.length, 0);
    const plan = planCall(model, chars, cap);
    if ("error" in plan) throw new Error(plan.error);
    console.log(`${sample.file}: ${pages.length} pages, ${chars} characters, ${template.name} checklist (${template.items.length} questions).`);
    console.log(`Model ${model}. Cap $${cap.toFixed(2)}. Estimated input ${plan.inputTokens} tokens. Output limited to ${plan.maxTokens} tokens. Worst case $${plan.worstCaseUsd.toFixed(4)}.`);
    if (values.dry) return console.log("Dry run: no call was made.");

    const client = new AnthropicClient(model, undefined, plan.maxTokens);
    const review = await reviewDocument({ name: sample.file, pages }, template, client);
    const cost = review.usage.costUsd ?? 0;
    console.log(`  done: ${review.answers.map((a) => a.status).join(" ")}  cost $${cost.toFixed(4)}  ${review.usage.inputTokens} in / ${review.usage.outputTokens} out`);
    const existing = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : { version: 1, generatedAt: new Date().toISOString(), model, entries: {} };
    existing.entries[sample.file] = { generatedAt: new Date().toISOString(), model: client.model, templateId: template.id, items: template.items.map((i) => ({ id: i.id, question: i.question })), review, pages };
    await writeFile(OUT, JSON.stringify(existing, null, 1) + "\n");
    console.log(`Merged ${sample.file} into ${OUT}. Cost $${cost.toFixed(4)} (cap $${cap.toFixed(2)}).`);
    return;
  }

  if (!values.all) throw new Error("Nothing was run. Use --only <sample file> --cap <dollars> for one sample, or --all to review every sample again (this costs money).");
  const client = new AnthropicClient();
  const entries: Record<string, unknown> = {};
  let spent = 0;
  for (const sample of SAMPLES) {
    if (spent > ALL_CAP_USD / 5) throw new Error(`Stopping: the first call cost $${spent.toFixed(4)}, over a fifth of the $${ALL_CAP_USD} cap.`);
    const template = getTemplate(sample.template);
    if (!template) throw new Error(`No template ${sample.template}`);
    const pages = await pdfToPages(new Uint8Array(await readFile(`samples/${sample.file}`)));
    console.log(`Reviewing ${sample.file} with the ${template.name} checklist (${template.items.length} questions)...`);
    const review = await reviewDocument({ name: sample.file, pages }, template, client);
    spent += review.usage.costUsd ?? 0;
    console.log(`  done: ${review.answers.map((a) => a.status).join(" ")}  cost $${(review.usage.costUsd ?? 0).toFixed(4)}  ${review.usage.inputTokens} in / ${review.usage.outputTokens} out`);
    entries[sample.file] = { templateId: template.id, items: template.items.map((i) => ({ id: i.id, question: i.question })), review, pages };
  }
  const out = { version: 1, generatedAt: new Date().toISOString(), model: client.model, entries };
  await writeFile(OUT, JSON.stringify(out, null, 1) + "\n");
  console.log(`Saved ${OUT}. Total cost $${spent.toFixed(4)} (cap $${ALL_CAP_USD}).`);
}

// Only run when called as a script, so the cap arithmetic can be imported by a test.
if (process.argv[1]?.endsWith("make-saved-results.ts")) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
