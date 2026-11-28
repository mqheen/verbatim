// Spending cap for eval runs (--max-cost). This is separate from cuad.ts: it only decides
// whether to START the next contract, and never touches how anything is scored.
//
// Before each contract it estimates that contract's cost. If the total so far plus the
// estimate would pass the cap, the run stops there, and the contracts not yet started
// are reported as skipped. The estimate is deliberately on the high side, so the real
// total ends up under the cap.

import { costUsd } from "../src/lib/pricing";

// Used for the first contract, before there is anything measured. A review of a full
// contract with 12 questions has produced well under this many output tokens (thinking
// included), so this is cautious.
export const DEFAULT_OUTPUT_TOKENS = 4000;
const PROMPT_OVERHEAD_TOKENS = 1500; // system prompt, checklist and schema
const CHARS_PER_TOKEN = 3; // cautious: real text is usually nearer 4
const SAFETY = 1.25; // headroom on top of what was measured

interface Seen {
  chars: number;
  inputTokens: number;
  outputTokens: number;
}

export class BudgetTracker {
  private seen: Seen[] = [];
  spentUsd = 0;

  constructor(
    readonly model: string,
    readonly capUsd: number,
  ) {}

  // Estimated cost of reviewing a contract with this many characters. null if the model
  // has no price in pricing.ts, which means the cap cannot be enforced.
  estimate(chars: number): number | null {
    const measuredIn = this.seen.length ? Math.max(...this.seen.map((s) => s.inputTokens / Math.max(s.chars, 1))) : null;
    const inputTokens = measuredIn === null ? chars / CHARS_PER_TOKEN + PROMPT_OVERHEAD_TOKENS : chars * measuredIn * SAFETY;
    const outputTokens = this.seen.length ? Math.max(...this.seen.map((s) => s.outputTokens)) * SAFETY : DEFAULT_OUTPUT_TOKENS;
    return costUsd(this.model, Math.ceil(inputTokens), Math.ceil(outputTokens));
  }

  // Whether the next contract may start. It may not if the estimate passes the cap.
  canStart(chars: number): { ok: boolean; estimateUsd: number | null } {
    const estimateUsd = this.estimate(chars);
    if (estimateUsd === null) return { ok: false, estimateUsd };
    return { ok: this.spentUsd + estimateUsd <= this.capUsd, estimateUsd };
  }

  record(chars: number, usage: { inputTokens: number; outputTokens: number; costUsd: number | null }) {
    this.spentUsd += usage.costUsd ?? 0;
    this.seen.push({ chars, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens });
  }
}

export function parseMaxCost(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`--max-cost must be a positive number of dollars, got "${raw}".`);
  return n;
}

export function skippedMessage(titles: string[], spentUsd: number, estimateUsd: number, capUsd: number): string {
  const list = titles.slice(0, 5).map((t) => `  - ${t.slice(0, 70)}`).join("\n");
  const more = titles.length > 5 ? `\n  ... and ${titles.length - 5} more` : "";
  return `Stopped by --max-cost $${capUsd.toFixed(2)}: spent $${spentUsd.toFixed(4)} so far, and the next contract is estimated at $${estimateUsd.toFixed(4)}.\nSkipped ${titles.length} contract${titles.length === 1 ? "" : "s"}:\n${list}${more}`;
}
