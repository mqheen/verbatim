// Runs the REAL model once on each sample PDF with its matching checklist and saves
// the results to src/lib/saved-results.json, which the app shows instantly for
// "Try a contract" and "Try a privacy policy". This calls the Claude API and costs
// money (a few cents), so it only runs when you ask it to:
//
//   npx tsx scripts/make-saved-results.ts
//
// A spending cap guards it: it stops before the second call if the first cost more than
// a fifth of the cap. Reads ANTHROPIC_API_KEY (and REVIEW_MODEL) from .env.local.
import { readFile, writeFile } from "node:fs/promises";
import { AnthropicClient } from "../src/lib/model";
import { pdfToPages } from "../src/lib/pdf";
import { reviewDocument } from "../src/lib/review";
import { SAMPLES } from "../src/lib/samples";
import { getTemplate } from "../src/lib/templates";

const CAP_USD = 0.25;

async function main() {
  process.loadEnvFile(".env.local");
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set in .env.local.");
  const client = new AnthropicClient();
  const entries: Record<string, unknown> = {};
  let spent = 0;
  for (const sample of SAMPLES) {
    if (spent > CAP_USD / 5) throw new Error(`Stopping: the first call cost $${spent.toFixed(4)}, over a fifth of the $${CAP_USD} cap.`);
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
  await writeFile("src/lib/saved-results.json", JSON.stringify(out, null, 1) + "\n");
  console.log(`Saved src/lib/saved-results.json. Total cost $${spent.toFixed(4)} (cap $${CAP_USD}).`);
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
