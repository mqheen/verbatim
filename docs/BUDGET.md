# API budget ledger

The rules are in `CLAUDE.md`. The project's API budget is **$30**:

| Bucket | Budget | Spent | Left |
| --- | --- | --- | --- |
| Eval (all runs together) | $15.00 | $4.3324 | $10.6676 |
| Live website | $10.00 | $0.0000 | $10.0000 |
| Development | $5.00 | $0.0960 | $4.9040 |

Add a line below after every real API run, and update the table. Mock runs cost nothing and are not listed.

| Date (UTC) | Bucket | What | Real cost |
| --- | --- | --- | --- |
| 2026-11-30 | Eval | CUAD baseline, first attempt: 40 contracts, claude-sonnet-5-5, `--max-cost 7`. 33 finished, 7 failed with "Connection error" (cost shown is the 33 that finished; the failed calls reported none). Discarded and rerun | $1.2771 |
| 2026-11-30 | Eval | CUAD baseline, complete: 40 of 40 contracts, current prompt, `--max-cost 7`. Saved as `eval/summary-baseline.json` | $1.4505 |
| 2026-11-30 | Eval | CUAD after the prompt change (whole sentences across line breaks): 40 of 40, `--max-cost 7`. Saved as `eval/summary.json` | $1.5038 |
| 2026-12-01 | Eval | CUAD with claude-haiku-5-5: same 40 contracts, current prompt, `--max-cost 3`, 40 of 40 finished. Saved as `eval/summary-haiku.json` | $0.1010 |
| 2026-12-02 | Development | `scripts/make-saved-results.ts --only sample-research-paper.pdf --cap 0.10`: one real review of the new sample research paper with the 12-question ML papers checklist, claude-sonnet-5-5 (28820 in / 1774 out, 7 found, 5 not in document, 0 thrown out). It came in under the cap, but the script's input estimate was about 10% low for this text (chemical notation, about 2 characters a token), so the cap was not strictly guaranteed; the estimate is now 2 characters a token | $0.0754 |
| 2026-11-28 | Development | `scripts/make-saved-results.ts`: one real review of each sample document (contract $0.0118, privacy policy $0.0088), model claude-sonnet-5-5 | $0.0206 |

Calls made before this ledger started were not tracked here.
