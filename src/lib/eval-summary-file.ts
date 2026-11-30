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

// The run made before the prompt change (eval/summary-baseline.json), if there is one.
export function loadBaselineSummary(): EvalSummary | null {
  return load("summary-baseline.json");
}

function load(name: string): EvalSummary | null {
  try {
    return parseEvalSummary(JSON.parse(readFileSync(join(process.cwd(), "eval", name), "utf8")));
  } catch {
    return null;
  }
}
