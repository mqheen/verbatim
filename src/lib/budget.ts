// The live site's spending plan, in one place so the default limit and the docs agree.
//
// The project's API budget is $30: $15 for evals, $10 for the live website, $5 for
// development (see CLAUDE.md). The live site is meant to cost about $5 a month, which
// leaves room for two months inside its $10 bucket.

export const LIVE_MONTHLY_TARGET_USD = 5;

// Model calls allowed per UTC day across all users. 5 calls at the measured average cost of the
// three sample documents (about $0.033 each: a contract $0.0118, a privacy policy $0.0088 and a
// research paper $0.0754) is about $4.90 a month. It was 16 while the two cheap samples were the only
// ones. A visitor can run any sample live, and a paper costs about seven times a contract, so adding
// the paper meant the old cap could have cost around $36 a month. Real documents are longer than the
// short samples, so the page limit and the per-user limit matter too.
export const DEFAULT_GLOBAL_DAILY_CALLS = 5;

// How many calls a day fit a monthly budget at a given cost per document (30-day month).
export function dailyCallsFor(monthlyBudgetUsd: number, costPerDocumentUsd: number): number {
  if (!(monthlyBudgetUsd > 0) || !(costPerDocumentUsd > 0)) return 0;
  return Math.floor(monthlyBudgetUsd / 30 / costPerDocumentUsd);
}

// What a daily cap costs in a 30-day month if it is used up every single day.
export function worstMonthUsd(dailyCalls: number, costPerDocumentUsd: number): number {
  return dailyCalls * costPerDocumentUsd * 30;
}

// The cap from the environment, or the default.
export function globalDailyCalls(env: Record<string, string | undefined>): number {
  const n = Number(env.VERBATIM_GLOBAL_DAILY_CALLS);
  return Number.isInteger(n) && n >= 0 && env.VERBATIM_GLOBAL_DAILY_CALLS !== undefined && env.VERBATIM_GLOBAL_DAILY_CALLS !== "" ? n : DEFAULT_GLOBAL_DAILY_CALLS;
}
