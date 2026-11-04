# How Verbatim works

Read this before an interview. Each part is something you should be able to explain in your own words.

## The flow

```
PDF --unpdf--> text per page --+--> Claude (structured output) --> answers + quotes
                               |                                        |
                               +-------> DocumentIndex <--- check each quote
                                                 |
                                     found / not found / thrown out --> table
```

## Files

| File | Job |
| --- | --- |
| `src/lib/pdf.ts` | PDF to one string per page |
| `src/lib/verify.ts` | Normalizes text and checks that quotes exist, returning the page |
| `src/lib/model.ts` | The prompt, the JSON schema, and the Claude API call |
| `src/lib/review.ts` | Runs one document: model call, then quote checks, usage, cost |
| `src/lib/templates.ts` | The ready-made checklists |
| `src/lib/mock.ts` | Fake model for trying the UI without a key |
| `src/app/api/review/route.ts` | The API route: one PDF per request |
| `src/components/ReviewApp.tsx` | The page: checklist editor, upload, table, detail view |
| `eval/cuad.ts` | Loads CUAD and computes the scores |
| `eval/run-cuad.ts` | The evaluation command |
| `tests/` | Tests for verification, the pipeline, and scoring |

## Decisions worth explaining

**Why check quotes in code?** A model can write a quote that sounds right but isn't in the document, or change a number ("twelve months" becoming "twenty-four months"). The tests include exactly that case. Checking every quote against the text turns "trust the model" into "trust the document."

**Why normalize first?** PDF text has curly quotes, words split across lines with hyphens, and odd spacing. The model often writes straight quotes and whole words. `normalize()` removes formatting differences (quote marks, dashes, hyphens inside words, whitespace, case) on both sides, but never changes words or numbers. A paraphrase or a changed number still fails.

**Why at least 4 words?** A quote like "the Company" appears in almost every contract, so matching it proves nothing.

**Why no "..."?** A quote with a gap could stitch together words from different places. Quotes must be one continuous passage.

**Why send text instead of the PDF file?** The model reads the same text the code checks against, so "found in the document" means the same thing for both. The tradeoff is that scanned PDFs with no text layer don't work. The app says so instead of failing silently.

**Why ignore the model's page numbers?** The page comes from where the code actually found the quote, so it can't be wrong.

**Structured outputs.** The request includes a JSON schema in `output_config.format`, with the item ids as an enum, so the answer always has the right shape. The code still validates it with zod, because refusals or running out of tokens can break the shape.

**One request per PDF.** The page sends documents one at a time. Results fill in as they finish, and no single request has to process a whole batch before a timeout.

**"Thrown out" is shown, not hidden.** If the model claimed an answer but no quote checked out, the cell says so. That tells the user the model tried to answer and the app refused to trust it.

## The evaluation

**Dataset.** CUAD's test split: contracts labeled by lawyers for 41 clause types. The contracts checklist maps 12 of its questions to CUAD categories.

**What's scored, per contract and clause type:**
- Did we say the clause is there, and is it? That gives TP, FP, FN, TN, then precision, recall, and F1.
- **Verified vs claimed.** "Claimed" counts what the model said before the quote check. Comparing the two shows what the check changes: it should lower false positives, and it can lower recall if the model's quote is slightly off.
- **Right clause quoted.** For correct "found" answers, at least half the quote's words must be inside a labeled span. A real sentence from the wrong section doesn't count.

**Limits to say out loud:**
- CUAD labels are spans for clause types, and the checklist questions are phrased as questions. The mapping is close but not identical. For example, CUAD's "Cap On Liability" label covers any clause about the cap.
- The quote-match threshold (half the words) is a choice. You can report results at other thresholds.
- A small run (10 contracts, 120 answers) has wide error bars. Report the count next to every percentage.

## Questions to be ready for

- What happens when the model invents a quote? (The tests show it.)
- Why not fuzzy matching? (Fuzzy matching lets changed numbers through. Normalization fixes formatting only.)
- What are the failure modes? (Scanned PDFs, quotes that cross a table cell, a correct answer paraphrased so it gets thrown out.)
- How much does a review cost? (The app shows tokens and cost for every run. The eval reports cost per contract.)
- How would you scale to 500-page documents? (Split into sections, run each, merge, and keep the same quote check.)
