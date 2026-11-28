# Verbatim: project rules

@AGENTS.md

Verbatim reviews PDFs against a checklist. Every answer must be backed by a quote that the code finds in the document text. See `README.md` and `docs/HOW_IT_WORKS.md` for the full picture.

## Rules

1. **No verified quote, no answer.** An answer is shown as "found" only if at least one of its quotes passes `DocumentIndex.check()` in `src/lib/verify.ts`. If the model claims an answer and no quote checks out, the status is "unsupported" (shown as "thrown out"), never "found". Page numbers always come from where the code found the quote, never from the model. Do not add any code path that shows model output as fact without this check.

2. **Never weaken the quote check or the eval scoring without asking first.** This covers:
   - `src/lib/verify.ts`: `normalize()`, `MIN_QUOTE_WORDS`, the ellipsis rule, exact substring matching (no fuzzy matching), and page lookup.
   - `eval/cuad.ts`: `quoteMatchesGold()` and its 0.5 threshold, `metrics()`, `score()`, and the verified vs claimed counting.

   "Weaken" includes loosening normalization, lowering thresholds, allowing fuzzy or partial matches, or changing how TP/FP/FN/TN are counted. Propose the change and wait for approval before editing these.

3. **Keep all tests passing.** Run `npm test` before calling any change done. Do not delete, skip, or loosen a test to make it pass. Also run `npm run typecheck` after TypeScript changes.

4. **No em dashes in user-facing text.** This includes UI strings, error messages, README, docs, the model prompt, and checklist templates. Use a period, comma, colon, or parentheses instead.

5. **No co-author lines in commit messages.** Do not add `Co-Authored-By:` or similar attribution trailers to commits.

## Budget

The total API budget for this project is **$30**, split into three buckets:

| Bucket | Budget |
| --- | --- |
| Eval (all runs together) | $15 |
| Live website | $10 |
| Development | $5 |

- Never run anything that could exceed what is left in a bucket without asking first. That includes eval runs, scripts that call the model, and anything that raises the live site's limits.
- Real eval runs must use `--max-cost` (see below) and be sized to fit the remaining eval budget.
- After any real API run, report the real cost (the scripts print it), and add a line to `docs/BUDGET.md`, which keeps the running total for each bucket.
- Development and e2e tests use the mock model. Real calls only with permission (rule above).

## Commands

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests (no API key needed) |
| `npm run typecheck` | Type check |
| `npm run dev` | Web app (set `VERBATIM_MOCK=1` in `.env.local` to run without an API key) |
| `npm run eval -- --mock --file eval/fixtures/cuad-mini.json` | Free eval dry run. Real eval runs cost money, so ask before running one. |
| `npm run eval -- --limit 10 --max-cost 2` | A real run that stops before the next contract once the total plus its estimated cost would pass $2. Prints what it skipped. |
