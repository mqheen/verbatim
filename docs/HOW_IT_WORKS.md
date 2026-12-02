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
| `src/lib/readout.ts` | The one-line readout under a verified quote: words, pages, lines, which formatting differences were ignored |
| `src/lib/minimap.ts`, `margin-notes.ts` | Minimap and margin-marker math, and collision-free placement of side notes |
| `src/lib/fuzzy.ts` | Matching for the command palette |
| `src/lib/ask-more.ts`, `compare.ts`, `session-store.ts`, `idb.ts` | Asking one more question, comparing documents, and the saved session |
| `src/lib/stage-timings.ts`, `replay-timeline.ts`, `loupe.ts` | Per-stage times, the replay timeline, and the loupe's source rectangle |
| `src/lib/queue.ts` | Which documents to start next (at most two at a time) |
| `src/lib/checklist-io.ts` | One definition of a valid checklist, for the server, import, share links and saved lists |
| `src/lib/report.ts` | JSON and printable report data, never including a thrown-out answer's explanation |
| `src/lib/ratelimit.ts` | The demo's per-IP limit and daily cap |
| `src/lib/eval-summary.ts` | The small committed eval summary the `/eval` page reads |
| `src/lib/supabase/*`, `src/proxy.ts` | The sign-in session: a client that acts as the user (row level security applies), one secret-key client for server jobs, and the proxy that refreshes the cookie |
| `src/lib/api-auth.ts`, `action-limits.ts`, `public-error.ts` | The first line of every account route (who is asking, plus a rate limit), the rate limits, and the filter that keeps internal error text off the page |
| `src/lib/limits.ts`, `quota.ts` | The daily limits that protect the API bill: a pure decision, and the atomic database claim |
| `src/lib/review-store.ts`, `history-data.ts`, `shared-data.ts` | Saving a review and its PDF, reading history, and reading a shared review by token |
| `src/lib/retention.ts`, `src/app/api/cron/retention/route.ts` | How long files are kept, and the daily job that deletes what is due |
| `src/lib/samples.ts`, `samples/CREDITS.md` | The three sample PDFs the app may serve (by exact name), the checklist each uses, and the credit for the one real paper |
| `src/components/onboarding/HeroQuoteCheck.tsx`, `src/lib/quote-check.ts` | The working quote check in the hero: the component, and the logic that arranges the real check's verdict, the match details, a few lines of the page, and the preset quotes taken from the saved review |
| `src/lib/home-preview.ts`, `src/components/onboarding/ScrollPreview.tsx` | The home page preview: one real answer from a saved review, built on the server, and the component that plays it once when it scrolls into view |
| `src/lib/share.ts`, `export.ts`, `admin-stats.ts` | Share tokens and expiry, the "download my data" zip, and the owner dashboard's numbers |
| `supabase/migrations/` | The database: tables, policies, the quota and admin functions, the private bucket |
| `e2e/` | Playwright tests in mock mode: the sample flow, sign-in (test-only login), saved reviews, limits, retention, sharing, account, owner dashboard, hardening |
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

**The home page preview is not staged.** The question, the model's quote, the page text, the highlight and the match details come from the saved review of a real run (`saved-results.json`), worked out on the server by `home-preview.ts` with the same code that places a highlight in the viewer, so the saved reviews are not sent to the browser with the page. If a quote cannot be placed, there is no preview at all rather than an invented one. The animation uses opacity and transform only, plays once, and is replaced by the finished state for people who ask for reduced motion.

**The hero quote check is the real check.** In the hero you can pick a quote or type one, and the verdict is `DocumentIndex.check` from `verify.ts`, run in your browser on the sample paper's real text. The match details are the app's own readout, and the few lines of the page shown under the verdict, with the quote marked, are placed by the same code the viewer uses to place a highlight. The preset quotes are not written for the page: "A real quote" is the first quote of a saved, verified answer (the paper's limitations answer), "One number changed" is that quote with one number changed to one the check really rejects (found by trying the change against the check), "Different capitals" is it with some words in capitals (the check ignores capitals, so it still verifies) and "Too short" is its first two words. All of this is worked out in `lib/quote-check.ts`, and `tests/quote-check.test.ts` checks every verdict against the real check. The first verdict is worked out on the server so the box is complete when the page appears, and the paper's full text (about 60 KB) is loaded after the page is idle, or at once when you touch the box, so the home page stays light. The box is read-only and the examples are disabled for the fraction of a second before the page's scripts take over: when they do, React resets the box to its starting text, and a quote typed in that gap used to be wiped out while the verdict was about something else.

**The samples.** There are three: a real research paper under CC BY 4.0 (credited in `samples/CREDITS.md` and wherever it appears), and two fictional documents. Signed out, a sample shows its saved results and a note ("Sign in to run it live"), and nothing else: no model call can be started without an account, and the server refuses any signed-out review request before it takes a usage slot. Signed in, "Run it live" is an ordinary review, charged to that user's daily limit and to the global cap. The daily call cap is sized from the saved runs' average cost (see `docs/DEPLOY.md`). Adding the paper, which costs about seven times a contract to review, is what moved the default cap from 16 to 5.

**Results keep their own questions.** An answer is tied to the question it was made for, so the results on screen are always read against the checklist as it was when they were made (`runChecklist` in `useReviewSession.ts`), never against the checklist being edited in the setup panel. Editing or swapping the checklist afterwards changes only the next run, and a short notice says so. Before this, swapping the template after a run emptied the table, showed "not answered yet" and "you edited the checklist" messages, and left the document panel blank. The filter and the search reset whenever the results are replaced, and a filter that is on always says so, with a Show all button.

**One checklist schema.** The server route, file import, share links (`#c=` plus the checklist, base64url) and saved lists all go through `parseChecklist`, so nothing from outside is used before it is validated.

**Demo mode** (`VERBATIM_DEMO=1`). The server refuses uploads and accepts only the name of a sample from a fixed list. Reviews are counted per IP (sliding window) and per day, in memory. A refused request uses nothing up. The limits and their weaknesses on serverless hosting are written in `ratelimit.ts`. `/api/config` is read per request so the build does not bake in the build machine's mode.

## Accounts, saved reviews and safety

The accuracy rule does not change with accounts: a saved answer is only ever one the quote check passed. Saving stores the page text, the answers and the verified quotes with page numbers the code found. Reopening a review shows them again without calling the model, and asking a new question runs only that question, again through the same check.

**Who can see what.** Every table has row level security with no access by default, and one policy per allowed operation: you can read and delete your own rows, and almost nothing else. What the pipeline produces (documents, answers, usage, share links) can only be written by the server, so nobody can forge a "verified" answer that someone else would then see on a shared page. The server acts as the signed-in user for ordinary reads and writes, so the database enforces ownership even if a route forgets to. The one key that bypasses all of that lives in one file (`src/lib/supabase/admin.ts`, marked `server-only`) and is used only after the caller has been identified. `scripts/rls-test.ts` proves it with two real users, and `tests/security.test.ts` fails if any browser code can reach a secret.

**The bill.** A document's daily allowance and a global daily cap on model calls are claimed in one atomic database step before the model is called, so two requests arriving together cannot both slip under a limit. The in-memory limiters (per address, per user) are a second guard for the server itself, not for the money.

**Sharing.** A share link is a random 256-bit token made on the server. A shared page is rendered on the server with narrowly scoped access, shows only questions, answers and verified quotes, and shows the PDF or the owner's name only if the owner opted in. A wrong, revoked or expired token all look the same as a page that does not exist.

**Keeping and deleting.** Files and rows have an expiry. A daily job deletes the stored files first, then the rows, and keeps the rows if the files could not be removed, so nothing is left orphaned. "Delete my account" does the same for everything, then removes the sign-in. Logs never hold document content: the app writes no logs of its own, and error text shown to people is filtered so a database or model error never reaches the page.

**The owner dashboard** (`/admin`) calls a database function that refuses anyone who is not an admin and returns counts and sums only. Those are the only usage numbers worth quoting publicly, because they come straight from the database.

## Design decisions

**Direction: an instrument.** The app should look like a precise measuring tool, because its job is measurement: did this quote appear in this document? That means flat paper, hairline rules, one sharp blue used only for "verified", and orange used only for "thrown out", so colour carries meaning and never decoration. Squared corners (1 to 4px radius), no soft shadows except on floating panels, numbered section labels, and small registration marks on panels. I tried three directions as working prototypes first (an evidence board, an instrument, and margin notes) and picked this one because it made the check itself the hero; the screenshots are in `docs/screenshots/lab/`.

**Fonts.** Archivo, a variable-width grotesque, set a little wide for headings and tight for the wordmark, so it reads as equipment labelling and not as a startup. Spline Sans Mono for labels, numbers and readouts, because its figures are properly tabular and the readouts line up. Both are free and self-hosted by `next/font`. I avoided the usual serif-on-cream look and the common "AI app" sans fonts.

**Highlights go behind the text.** The old approach drew boxes and rings over the page, which hid words. Now the page canvas is drawn with `mix-blend-mode: multiply` over a tint layer inside an isolated stacking context: white paper shows the tint, black glyphs stay black. Tints are 10% (quotes), 17% (hovered row), 24% (selected), all one blue, on a page that is white in both themes, so the contrast of near-black text on the strongest tint is about 11:1 in light and dark. A selected quote also gets a numbered marker and a rule in the page's left gutter, outside the page, so a marker can never cover text whatever the PDF's margins are.

**The readout only says what the code knows.** `buildReadout` takes the raw quote and the span `locateQuote` already finds. A verified quote is by definition an exact match of the normalized text, so it says "Exact match", then the word count, the pages, the extracted-text lines, and which formatting differences were present in the raw text (curly apostrophes, a hyphenated line break, extra spaces, capitalization). It never claims a similarity score or a confidence, because `verify.ts` has none. `verify.ts` is untouched.

**Honest counts and times.** The three counts are real counts; the bar is the same split. Time per stage is measured in the browser when each stage event arrives (so it includes the network), and a stage that never reported shows "n/a". In mock mode the cost reads "none".

**The minimap.** `markPositions` gives each verified quote a position along the whole document (its share of its page's text, which is an estimate), `viewWindow` maps the visible area to the strip, and dragging the window or clicking the strip is `scrollTopAfterDrag` and `scrollTopForCenter`. Only quotes with a place in the document get a tick. It is a real `role="slider"` with arrow, Home and End keys.

**How margin notes avoid each other.** `placeNotes` sorts the notes by the y position of their quote, then sweeps down pushing each below the one before it, then sweeps back up if the stack runs past the bottom. Order is kept and nothing overlaps, and each note moves as little as it can. It is a pure function with tests. The notes are re-measured on scroll, resize and when pages finish drawing, at most once per frame.

**The command palette.** Every action is a command with a label and a group. `fuzzyScore` requires every typed word to match, scoring a plain substring best (better at the start of a word) and scattered letters worst, so "non comp" finds "non-compete". It is a native `<dialog>` (focus trap and Esc for free) with the combobox and listbox roles.

**Ask one more question** sends the same `/api/review` request with a shorter checklist (only the questions that document has no answer for) and merges the result with `mergeReview`, which adds tokens, cost and time. The server path, the prompt and the quote check are the same as for a full review, and an e2e test checks the request body contains only the new question.

**Compare** reports whether extracted text differs and which words are not in the other quotes (`compareRow`). It never says one answer is better or correct.

**Session restore** keeps the last run in IndexedDB, in this browser only. The PDFs are kept only if they all fit in 12 MB, so a saved session is never half viewable. What comes back is validated (`parseSession`) and anything unexpected reads as no session. Every storage call is wrapped, so a blocked or full store never breaks the page.

**Performance.** Animations use transforms and opacity or `requestAnimationFrame`, never layout. The minimap, notes and in-view tracking each do their work at most once per frame and only update React state when the result changed. Pages draw only when near the viewport, and a page drops its measured highlight boxes the moment it redraws so a stale tint is never shown. The loupe copies pixels from the existing canvas and creates nothing per move.

**Accessibility.** Everything is reachable by keyboard, and the shortcuts dialog lists every shortcut. States differ by icon and pattern as well as colour (hatching for thrown out, a dashed circle for not in document). Focus rings are drawn inward inside tight groups so nothing clips them. The count-up, the scan lights, the note transitions and the highlight flash are all off under reduced motion, and the replay becomes a plain list. Both themes were checked for contrast.

## The evaluation

**Dataset.** CUAD's test split: contracts labeled by lawyers for 41 clause types. The contracts checklist maps 12 of its questions to CUAD categories.

**What's scored, per contract and clause type:**
- Did we say the clause is there, and is it? That gives TP, FP, FN, TN, then precision, recall, and F1.
- **Verified vs claimed.** "Claimed" counts what the model said before the quote check. Comparing the two shows what the check changes: it should lower false positives, and it can lower recall if the model's quote is slightly off.
- **Right clause quoted.** For correct "found" answers, at least half the quote's words must be inside a labeled span. A real sentence from the wrong section doesn't count.

**What the runs found (40 contracts, 12 questions each, 2026-11-30).** Sonnet 5.5 with the current prompt: precision 91.4%, recall 88.7%, F1 90.0%, and the quote check changed nothing in the headline numbers (claimed and verified were equal), because every claimed answer that was a true positive had a quote that passed. Two experiments are kept on the Accuracy page as honest results, not as wins: asking for whole-sentence quotes made it slightly worse (F1 89.0%, 3 answers thrown out), and Haiku 5.5 is 14 times cheaper per contract but much less precise (79.1%). The full tables are in `docs/REVAMP_LOG.md`.

**Running it, and the options.** The steps to download the data and start a run are in the README. `npm run eval` takes these options:

- `--limit 40` is how many contracts to review (default 10), and `--offset 10` skips the first ones. Contracts are taken in title order, after leaving out any longer than `--max-chars` (default 200000 characters).
- `--max-cost 7` stops the run before the next contract once the total so far plus that contract's estimated cost would pass this many dollars, and lists what was skipped. Use it on every real run.
- `--model claude-haiku-5-5` picks the model (default `REVIEW_MODEL`, which is Sonnet 5.5), and `--effort low|medium|high` sets the thinking effort. A model needs a price in `src/lib/pricing.ts` for `--max-cost` to work.
- `--mock --file eval/fixtures/cuad-mini.json` is a free dry run on two fake contracts. It never writes a summary, because its numbers mean nothing.
- `--file` points at a different dataset file (default `eval/data/test.json`).

A real run saves its full results in `eval/results/` (not committed) and a small summary in `eval/summary.json`, which the Accuracy page reads. The Haiku run and the reverted prompt experiment are kept as `eval/summary-haiku.json` and `eval/summary-prompt-experiment.json`.

**Limits to say out loud:**
- CUAD labels are spans for clause types, and the checklist questions are phrased as questions. The mapping is close but not identical. For example, CUAD's "Cap On Liability" label covers any clause about the cap.
- The quote-match threshold (half the words) is a choice. You can report results at other thresholds.
- A small run (10 contracts, 120 answers) has wide error bars. Report the count next to every percentage.

## Testing and checks

```bash
npm test                  # unit tests, no API key needed
npm run test:e2e          # browser tests in mock mode (starts and stops its own server)
scripts/e2e-copy.sh       # the same, from a throwaway copy, if a dev server is already running here
npm run lint && npm run typecheck
npm run db:rls-test       # row level security: a second user cannot touch the first user's data (needs Supabase; never calls Claude)
npm run build && npm run check:bundle   # no secret in the files the browser downloads
```

The browser tests run against the fake model, so they never call Claude. They need Chromium (`npx playwright install chromium`).

**Test accounts clean up after themselves.** The tests sign in as throwaway accounts (`e2e-<hex>@example.test`) in the same Supabase project as everything else. The e2e server writes each account it makes to a ledger in the system temp folder, and Playwright's global teardown (`e2e/global-teardown.ts`) removes every one of them at the end of every run, even when tests fail, together with their stored PDFs and usage rows. A second pass removes any test account created since the run began. The set-up step removes whatever a run that crashed left behind. The deletion code (`e2e/cleanup.ts`) only acts on addresses matching that exact pattern and checks again before each delete. `npm run e2e:clean` lists any test accounts that are still there (add `-- --delete` to remove them, and `-- --orphans` to also list or remove stored PDFs whose account is gone).

**Test accounts and the owner dashboard.** While a test account exists it is counted in the dashboard's Users, Reviews and Documents totals, because those are plain counts of the tables. Its usage rows are not counted in model calls, cost, cost per document or the chart, because those leave out the mock model. Since the accounts are removed at the end of each run, the totals are only off during a run, or after a crash until the next run's set-up (or `npm run e2e:clean`) removes them.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the web app |
| `npm test` | Runs the unit tests (no API key needed) |
| `npm run test:e2e` | Browser tests against the fake model (no API cost) |
| `npm run eval` | Scores the contracts checklist on CUAD (costs money, see the README) |
| `npm run typecheck` | Type checks the project |
| `npm run db:migrate` | Applies the database migrations in `supabase/migrations/` |
| `npm run db:rls-test` | Checks row level security with two throwaway users |
| `npm run check:bundle` | After a build, fails if a secret is in the files the browser downloads |

## Questions to be ready for

- How do you know the replay is honest? (Its steps come from the stored review and from re-running the same deterministic check. Tests cover the ordering, including a quote that was rejected without being searched for.)
- Why does the page stream events instead of faking a progress bar? (The model call has no progress to report. Real stages are all that is true, so those are all that is shown.)
- What stops a public demo from running up a bill? (Samples only, per-IP limit, daily cap, and a spend limit at the provider. The in-memory counters are a guard rail, and the file says why.)
- How do you stop a bad share link or import from doing harm? (It is parsed and validated with the same schema as the server before use, and size limited.)
- How do you test the UI without paying for the API? (A mock model with a built-in invented quote, and Playwright smoke tests against it.)

- What happens when the model invents a quote? (The tests show it.)
- Why are the highlights behind the text? (So nothing ever hides a word: the canvas is multiplied over a tint layer. A numbered marker in the page margin carries the identity of the quote.)
- What does the readout under a quote claim? (Only what the code knows: it matched exactly after normalizing, how many words, which pages and extracted lines, and which formatting differences were ignored. No score, because the check has no score.)
- How do margin notes avoid overlapping? (`placeNotes`: sort by position, sweep down, then back up at the edge. Pure and tested.)
- Why not fuzzy matching? (Fuzzy matching lets changed numbers through. Normalization fixes formatting only.)
- What are the failure modes? (Scanned PDFs, quotes that cross a table cell, a correct answer paraphrased so it gets thrown out.)
- How much does a review cost? (The app shows tokens and cost for every run. The eval reports cost per contract.)
- How would you scale to 500-page documents? (Split into sections, run each, merge, and keep the same quote check.)
