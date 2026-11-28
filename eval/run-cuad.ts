// Runs the contracts checklist over CUAD contracts and scores it against the
// expert labels. Prints a summary and saves full results to eval/results/.
//
// Usage:
//   npm run eval -- --limit 10
//   npm run eval -- --file eval/data/test.json --limit 25 --model claude-sonnet-5-5 --effort medium
//   npm run eval -- --mock --file eval/fixtures/cuad-mini.json   (dry run, no API calls)
//
//   npm run eval -- --limit 25 --max-cost 2.50   (stops before a contract that would pass $2.50)
//
// Real runs call the Claude API and cost money. The script prints the actual
// cost at the end. --max-cost stops the run before the next contract once the
// total so far plus that contract's estimated cost would pass the cap, and lists
// what was skipped (see eval/budget.ts).

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { MockClient } from "../src/lib/mock";
import { AnthropicClient, type ModelClient } from "../src/lib/model";
import { buildEvalSummary } from "../src/lib/eval-summary";
import { reviewDocument } from "../src/lib/review";
import { getTemplate } from "../src/lib/templates";
import type { Checklist } from "../src/lib/types";
import { BudgetTracker, parseMaxCost, skippedMessage } from "./budget";
import { parseCuad, quoteMatchesGold, score, type CellResult } from "./cuad";

try {
  process.loadEnvFile(".env.local");
} catch {
  // fine: rely on the shell environment
}

const { values: args } = parseArgs({
  options: {
    file: { type: "string", default: "eval/data/test.json" },
    limit: { type: "string", default: "10" },
    offset: { type: "string", default: "0" },
    "max-chars": { type: "string", default: "200000" },
    model: { type: "string" },
    effort: { type: "string" },
    mock: { type: "boolean", default: false },
    "max-cost": { type: "string" },
  },
});

const pct = (x: number | null) => (x === null ? "n/a" : `${(x * 100).toFixed(1)}%`);

async function main() {
  const contracts = parseCuad(JSON.parse(readFileSync(args.file!, "utf8")))
    .sort((a, b) => a.title.localeCompare(b.title));

  const template = getTemplate("contracts")!;
  const known = new Set(contracts.flatMap((c) => [...c.labels.keys()]));
  const missing = template.items.filter((i) => !known.has(i.cuadCategory!.toLowerCase()));
  if (missing.length > 0) {
    const names = [...new Set(contracts.flatMap((c) => [...c.categoryNames.values()]))].sort();
    console.error(`These template categories are not in the dataset: ${missing.map((m) => m.cuadCategory).join(", ")}`);
    console.error(`Categories in the file: ${names.join(", ")}`);
    process.exit(1);
  }
  const checklist: Checklist = template;

  const maxChars = Number(args["max-chars"]);
  const offset = Number(args.offset);
  const limit = Number(args.limit);
  const eligible = contracts.filter((c) => c.text.length <= maxChars);
  const picked = eligible.slice(offset, offset + limit);
  const skippedLong = contracts.length - eligible.length;

  const client: ModelClient = args.mock
    ? new MockClient()
    : new AnthropicClient(args.model, args.effort as "low" | "medium" | "high" | undefined);

  // The spending cap. A mock run costs nothing, so it is never limited.
  const cap = parseMaxCost(args["max-cost"]);
  const tracker = cap !== null && !args.mock ? new BudgetTracker(client.model, cap) : null;
  if (tracker && tracker.estimate(1000) === null) {
    console.error(`--max-cost cannot be enforced: ${client.model} has no price in src/lib/pricing.ts. Add it there first.`);
    process.exit(1);
  }

  console.log(`Model: ${client.model}${args.mock ? " (MOCK, numbers are meaningless)" : ""}`);
  if (tracker) console.log(`Spending cap: $${cap!.toFixed(2)} (--max-cost)`);
  console.log(`Contracts: ${picked.length} (offset ${offset}; ${skippedLong} skipped as longer than ${maxChars} chars)`);
  console.log(`Questions per contract: ${checklist.items.length}\n`);

  const cells: CellResult[] = [];
  const perDoc: { title: string; inputTokens: number; outputTokens: number; costUsd: number | null; latencyMs: number; error?: string }[] = [];

  let skipped: string[] = [];
  for (const [i, contract] of picked.entries()) {
    if (tracker) {
      const next = tracker.canStart(contract.text.length);
      if (!next.ok) {
        skipped = picked.slice(i).map((c) => c.title);
        console.log("\n" + skippedMessage(skipped, tracker.spentUsd, next.estimateUsd ?? 0, tracker.capUsd) + "\n");
        break;
      }
    }
    process.stdout.write(`[${i + 1}/${picked.length}] ${contract.title.slice(0, 60)} ... `);
    try {
      const review = await reviewDocument({ name: contract.title, pages: [contract.text] }, checklist, client);
      perDoc.push({ title: contract.title, ...review.usage });
      tracker?.record(contract.text.length, review.usage);
      for (const item of checklist.items) {
        const gold = contract.labels.get(item.cuadCategory!.toLowerCase()) ?? [];
        const a = review.answers.find((x) => x.itemId === item.id)!;
        cells.push({
          contract: contract.title,
          itemId: item.id,
          category: item.cuadCategory!,
          goldPresent: gold.length > 0,
          status: a.status,
          quotes: a.quotes,
          droppedQuotes: a.droppedQuotes,
          quoteMatchesGold: gold.length > 0 && a.status === "found" ? quoteMatchesGold(a.quotes.map((q) => q.text), gold) : null,
        });
      }
      console.log(`done in ${(review.usage.latencyMs / 1000).toFixed(1)}s`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      perDoc.push({ title: contract.title, inputTokens: 0, outputTokens: 0, costUsd: 0, latencyMs: 0, error: message });
      console.log(`FAILED: ${message}`);
    }
  }

  const overall = score(cells);
  const byCategory = checklist.items.map((item) => ({
    category: item.cuadCategory!,
    ...score(cells.filter((c) => c.itemId === item.id)),
  }));

  const ok = perDoc.filter((d) => !d.error);
  const totalCost = ok.every((d) => d.costUsd !== null) ? ok.reduce((s, d) => s + (d.costUsd ?? 0), 0) : null;
  const avgLatency = ok.length ? ok.reduce((s, d) => s + d.latencyMs, 0) / ok.length : 0;

  console.log("\nOverall (does the contract have this clause?)");
  console.table({
    "after quote check": row(overall.verified),
    "model claims only": row(overall.claimed),
  });
  console.log(`Right clause quoted (of correct "found" answers): ${pct(overall.quoteMatchRate)}`);
  console.log(`Quotes kept: ${overall.quotesKept}, dropped as not in contract: ${overall.quotesDropped}`);
  console.log(`Answers thrown out (no real quote): ${overall.unsupportedAnswers}`);
  console.log(`Failed contracts: ${perDoc.length - ok.length}`);
  if (skipped.length > 0) console.log(`Skipped by --max-cost: ${skipped.length}`);
  console.log(`Cost: ${totalCost === null ? "n/a (model not in pricing.ts)" : `$${totalCost.toFixed(4)} total, $${(totalCost / Math.max(ok.length, 1)).toFixed(4)} per contract`}`);
  console.log(`Average latency per contract: ${(avgLatency / 1000).toFixed(1)}s`);

  console.log("\nBy category (after quote check)");
  console.table(Object.fromEntries(byCategory.map((c) => [c.category, row(c.verified)])));

  mkdirSync("eval/results", { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outPath = join("eval/results", `${stamp}-${client.model}.json`);
  writeFileSync(
    outPath,
    JSON.stringify({ args, model: client.model, contracts: picked.length, skippedByMaxCost: skipped, overall, byCategory, totalCost, avgLatencyMs: avgLatency, perDoc, cells }, null, 2),
  );
  console.log(`\nFull results saved to ${outPath}`);

  // A small summary that can be committed, which the /eval page shows. Mock
  // runs never write one, because their numbers mean nothing.
  if (args.mock) {
    console.log("Mock run: eval/summary.json was not written.");
  } else if (ok.length === 0) {
    console.log("No contract finished: eval/summary.json was not written.");
  } else {
    const summary = buildEvalSummary({
      now: new Date(),
      model: client.model,
      contracts: ok.length,
      failedContracts: perDoc.length - ok.length,
      questionsPerContract: checklist.items.length,
      overall,
      totalCostUsd: totalCost,
      avgLatencyMs: avgLatency,
    });
    writeFileSync("eval/summary.json", JSON.stringify(summary, null, 2) + "\n");
    console.log("Summary saved to eval/summary.json (small, safe to commit).");
  }
}

function row(m: { precision: number | null; recall: number | null; f1: number | null; accuracy: number | null; tp: number; fp: number; fn: number; tn: number }) {
  return {
    precision: pct(m.precision),
    recall: pct(m.recall),
    f1: pct(m.f1),
    accuracy: pct(m.accuracy),
    "TP/FP/FN/TN": `${m.tp}/${m.fp}/${m.fn}/${m.tn}`,
  };
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
