import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEvalSummary, type EvalSummary } from "./eval-summary";

// Reads eval/summary.json for the /eval page. Returns null when the file is
// missing or does not validate, so the page shows its empty state instead of
// failing. The page is built ahead of time, so a new summary shows up after
// the next build or deploy.
export function loadEvalSummary(): EvalSummary | null {
  try {
    const path = process.env.VERBATIM_EVAL_SUMMARY || join(process.cwd(), "eval", "summary.json");
    return parseEvalSummary(JSON.parse(readFileSync(path, "utf8")));
  } catch {
    return null;
  }
}
