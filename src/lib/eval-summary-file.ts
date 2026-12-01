import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEvalSummary, type EvalSummary } from "./eval-summary";

// Reads eval/summary.json for the /eval page. Returns null when the file is
// missing or does not validate, so the page shows its empty state instead of
// failing. The page is built ahead of time, so a new summary shows up after
// the next build or deploy.
export function loadEvalSummary(): EvalSummary | null {
  return load("summary.json");
}

// The prompt experiment that was tried and reverted (eval/summary-prompt-experiment.json), if present.
export function loadExperimentSummary(): EvalSummary | null {
  return load("summary-prompt-experiment.json");
}

// The same contracts reviewed with Haiku (eval/summary-haiku.json), if present.
export function loadHaikuSummary(): EvalSummary | null {
  return load("summary-haiku.json");
}

function load(name: string): EvalSummary | null {
  try {
    return parseEvalSummary(JSON.parse(readFileSync(join(process.cwd(), "eval", name), "utf8")));
  } catch {
    return null;
  }
}
