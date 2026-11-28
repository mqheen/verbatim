# Deploying Verbatim

This file is started in the budget work and finished in Phase 11 (Vercel variables, Google redirect URIs, cron, and the full pre-launch checklist). The spending settings are first, because they matter most.

## Spending settings

The project's API budget is $30 in total: $15 for evals, $10 for the live website, $5 for development (`CLAUDE.md`, `docs/BUDGET.md`). The live site is meant to cost about **$5 a month**.

| Variable | Default | What it limits |
| --- | --- | --- |
| `VERBATIM_GLOBAL_DAILY_CALLS` | **16** | Model calls per UTC day across all users. The most important one. |
| `VERBATIM_LIMIT_DOCS_PER_DAY` | 10 | Reviewed documents per signed-in user per UTC day. |
| `VERBATIM_LIMIT_PAGES` | 60 | Pages per document. |
| `VERBATIM_LIMIT_FILE_MB` | 20 | File size. |
| `VERBATIM_RATE_PER_IP`, `VERBATIM_RATE_WINDOW_MIN`, `VERBATIM_DAILY_CAP` | 6, 60, 100 | The signed-out demo limiter (in memory, per server instance). Sample reviews only, so it is a second guard. |

**Why 16.** The two saved real runs cost $0.0118 (contract) and $0.0088 (privacy policy), about $0.0103 each. 16 calls a day for 30 days at that price is $4.94. So the cap holds a month near $5 even if it is used up every single day, and the $10 live bucket covers two months. A test recomputes this from the saved results and fails if the default drifts from $5 a month.

**What the cap does not cover.**
- Real documents are longer than the two samples, so one call can cost more than $0.0103. A 60-page document can cost several cents. The page limit (60) bounds that, and the daily call cap bounds how often. If you see the real average cost per document (the owner dashboard shows it) rise above about $0.01, lower the cap in proportion: `calls per day = monthly budget / 30 / cost per document`.
- With a per-user limit of 10 and a global cap of 16, one person can use most of a day's allowance. For a public launch, consider setting `VERBATIM_LIMIT_DOCS_PER_DAY` to 3.
- The global cap is counted exactly in the database. The signed-out demo limiter is not (it lives in server memory), so also set a **spend limit in the Anthropic console** that matches the bucket.

**Changing it.** Set `VERBATIM_GLOBAL_DAILY_CALLS` in Vercel (Settings, then Environment Variables) and redeploy. Before raising it, check the remaining live budget in `docs/BUDGET.md`.
