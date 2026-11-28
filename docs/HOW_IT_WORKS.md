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
| `src/components/ReviewApp.tsx` | A thin shell: landing page before a run, the three-zone workspace after |
| `src/components/review/useReviewSession.ts` | All run state: checklist, files, results, the two-at-a-time scheduler, cancel, retry, exports |
| `src/components/review/*` | The pieces: checklist editor, upload, results table and matrix, answer cells, viewer, replay |
| `src/lib/stages.ts`, `review-client.ts` | The real review stages, streamed from the server as one JSON event per line |
| `src/lib/highlights.ts`, `locate.ts` | Where each verified quote sits on its page, for highlighting only |
| `src/lib/replay.ts` | Turns a real review into the replay's steps and frames |
| `src/lib/queue.ts` | Which documents to start next (at most two at a time) |
| `src/lib/checklist-io.ts` | One definition of a valid checklist, for the server, import, share links and saved lists |
| `src/lib/report.ts` | JSON and printable report data, never including a thrown-out answer's explanation |
| `src/lib/ratelimit.ts` | The demo's per-IP limit and daily cap |
| `src/lib/eval-summary.ts` | The small committed eval summary the `/eval` page reads |
| `e2e/` | Playwright smoke tests in mock mode |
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

## How the app is put together

**Real stages, not fake progress.** `/api/review` streams events: `extracting`, `waiting` (the model was called), `checking` (the model answered), then `done` or `error`. The page advances a stage only when its event arrives. The scan line over the pages moves only during `waiting`, because that is when the model is working, and it is hidden for users who ask for reduced motion.

**Cancel really cancels.** The page aborts its request, the route passes the abort signal to the model call, so a cancelled review stops costing money.

**The viewer only displays.** `locate.ts` repeats the steps of `normalize()` while remembering which raw characters each normalized character came from, so it can find the same match `verify.ts` found and map it to a text item on the rendered PDF page. If its own result ever differed from `normalize()` it gives up and shows no highlight rather than a wrong one. Only found answers produce highlights, so a thrown-out answer never gets one.

**The replay is built from data.** `buildReplay` takes a finished review. Each verified quote is placed with `locateQuote`. Each dropped quote is checked again with `DocumentIndex.check()`, which is deterministic, to get its real reason (not in the document, too short, or an ellipsis). `replayFrames` turns the steps into frames: walk page by page to where a kept quote was found, search every page for one that is missing, and for a quote rejected before any search (too short, ellipsis) do not search, because the code did not. Both are pure functions with tests. The spider only animates the frames.

**Two at a time.** `queue.ts` decides which waiting documents to start given what is running. A finished, failed or cancelled document frees its slot, so one failure never blocks the others.

**One checklist schema.** The server route, file import, share links (`#c=` plus the checklist, base64url) and saved lists all go through `parseChecklist`, so nothing from outside is used before it is validated.

**Demo mode** (`VERBATIM_DEMO=1`). The server refuses uploads and accepts only the name of a sample from a fixed list. Reviews are counted per IP (sliding window) and per day, in memory. A refused request uses nothing up. The limits and their weaknesses on serverless hosting are written in `ratelimit.ts`. `/api/config` is read per request so the build does not bake in the build machine's mode.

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

- How do you know the replay is honest? (Its steps come from the stored review and from re-running the same deterministic check. Tests cover the ordering, including a quote that was rejected without being searched for.)
- Why does the page stream events instead of faking a progress bar? (The model call has no progress to report. Real stages are all that is true, so those are all that is shown.)
- What stops a public demo from running up a bill? (Samples only, per-IP limit, daily cap, and a spend limit at the provider. The in-memory counters are a guard rail, and the file says why.)
- How do you stop a bad share link or import from doing harm? (It is parsed and validated with the same schema as the server before use, and size limited.)
- How do you test the UI without paying for the API? (A mock model with a built-in invented quote, and Playwright smoke tests against it.)

- What happens when the model invents a quote? (The tests show it.)
- Why not fuzzy matching? (Fuzzy matching lets changed numbers through. Normalization fixes formatting only.)
- What are the failure modes? (Scanned PDFs, quotes that cross a table cell, a correct answer paraphrased so it gets thrown out.)
- How much does a review cost? (The app shows tokens and cost for every run. The eval reports cost per contract.)
- How would you scale to 500-page documents? (Split into sections, run each, merge, and keep the same quote check.)
