# API budget ledger

The rules are in `CLAUDE.md`. The project's API budget is **$30**:

| Bucket | Budget | Spent | Left |
| --- | --- | --- | --- |
| Eval (all runs together) | $15.00 | $0.0000 | $15.0000 |
| Live website | $10.00 | $0.0000 | $10.0000 |
| Development | $5.00 | $0.0206 | $4.9794 |

Add a line below after every real API run, and update the table. Mock runs cost nothing and are not listed.

| Date (UTC) | Bucket | What | Real cost |
| --- | --- | --- | --- |
| 2026-11-28 | Development | `scripts/make-saved-results.ts`: one real review of each sample document (contract $0.0118, privacy policy $0.0088), model claude-sonnet-5-5 | $0.0206 |

Calls made before this ledger started were not tracked here.
