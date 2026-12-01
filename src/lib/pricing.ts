// Prices in US dollars per million tokens, from
// https://platform.claude.com/docs/en/models/overview and
// https://platform.claude.com/docs/en/models/haiku-5-5/overview (checked Nov 2026).
// Update these if prices change. Models not listed get cost = null.
//
// Claude Haiku 5.5 is the one model with a prompt-size tier: prompts of up to 100,000 tokens
// cost $0.10 in and $0.50 out, and prompts over 100,000 tokens cost $0.50 in and $2.50 out. A
// request over the line is charged the higher rate on all of its tokens (the cautious reading,
// so a cost is never under-reported).
interface Price {
  input: number;
  output: number;
  /** Rates for a request whose prompt is longer than `aboveInputTokens`. */
  longPrompt?: { aboveInputTokens: number; input: number; output: number };
}

const PRICES: Record<string, Price> = {
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, longPrompt: { aboveInputTokens: 100_000, input: 0.5, output: 2.5 } },
};

export function costUsd(model: string, inputTokens: number, outputTokens: number): number | null {
  const p = PRICES[model];
  if (!p) return null;
  const rate = p.longPrompt && inputTokens > p.longPrompt.aboveInputTokens ? p.longPrompt : p;
  return (inputTokens * rate.input + outputTokens * rate.output) / 1_000_000;
}
