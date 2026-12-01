# Verbatim

Upload documents, pick or write a checklist, and get a table of answers. Every answer comes with a quote, and the code checks that the quote really appears in the document. If it doesn't, the answer is thrown out.

Works for any kind of document. It ships with checklists for contracts, privacy policies, ML research papers, and apartment leases, and you can write your own questions.

**Not legal advice.** Always read the quoted passage yourself.

![Results beside the document viewer, with the answer's quote highlighted in the PDF](docs/screenshots/detail-readme-1440-light.png)

## What you can do

- **Review in one click.** "Try a contract" or "Try a privacy policy" runs a real review of a sample and shows the results.
- **Read the ledger.** One row per question. A verified row leads with the quote, and the one you open shows a readout of what the check did (`Exact match · 32 words · p.1 · lines 8-10 · normalized: line break`). "Not in document" is one quiet line. A thrown-out answer is hatched and never shows the model's explanation.
- **Filter with the counts.** The three big numbers (verified, not in document, thrown out) are the filters, with a bar showing the split.
- **See the quote on the page.** Highlights sit behind the text, so nothing is ever drawn over a word, and a numbered marker sits in the page margin. Previous and Next step through the answers.
- **Ask a new question.** Type it under the counts and press Enter. Only that question is asked, of every document, and merged into the results. You can also type a question into the command palette.
- **Export.** CSV, JSON, or a printable report.
- **Compare documents.** With two or more documents, Table, Matrix and Compare appear. Compare shows two to four side by side with the words that differ underlined. It says whether the text differs, never which is better.
- **More, when you want it.** One menu holds search, timings and cost, the quote-check replay (with a timeline you can step and scrub), a page map, zoom controls, a magnifier, side notes beside the document, the extracted text, a citation copy, and Clear session.
- **Work from the keyboard.** Ctrl+K (Cmd+K on a Mac) opens a command palette that can do everything. `j` and `k` step through answers, `1` `2` `3` filter, `/` searches, `a` asks, `c` copies a citation. Help lists them all.
- **Pick up where you left off.** The last run is kept in your browser (and only there). Clear it from the More menu.
- **Use your own checklist.** Start from a template, edit, reorder, add guidance, save it on your device, import or export it as JSON, or share it as a link.
- **Run a batch.** Drop several PDFs, two are reviewed at a time, with cancel and retry per document.
- **Sign in to keep your work.** With Google sign-in, reviews are saved to your account: reopen one from History with its PDF, rename or delete it, ask a new question later, and keep checklists across devices. Signed out, everything works as before and nothing is saved on a server.
- **Share a review, read-only.** Make a link to a saved review (optionally with the PDF, optionally showing your name, optionally expiring). Anyone with the link can read it, and you can revoke it at any time.
- **Own your data.** Settings has "Download all my data" (a zip) and "Delete my account and all data". The [`/privacy`](src/app/privacy/page.tsx) page says in plain words what is stored and for how long. Saved PDFs and results are deleted automatically after a set number of days (30 by default).
- **Check the numbers.** The Accuracy page ([`/eval`](src/app/eval/page.tsx)) shows results against labeled contracts, or says honestly that none have been run.

| The command palette | Compare two documents |
| --- | --- |
| ![The command palette filtering to the answers about renewal](docs/screenshots/palette-readme-1440-light.png) | ![Two documents side by side, quotes lined up](docs/screenshots/compare-readme-1440-light.png) |

| The quote check, with its timeline | On a phone |
| --- | --- |
| ![The replay with a scrubbable timeline](docs/screenshots/replay-readme-1440-dark.png) | ![The ledger on a narrow screen](docs/screenshots/results-readme-390-light.png) |

The in-app explainer is at `/how-it-works`, and [`docs/HOW_IT_WORKS.md`](docs/HOW_IT_WORKS.md) has the architecture and the decisions behind it.

## How it works

1. The PDF is turned into text, one string per page.
2. Claude reads the text and the checklist and answers in a fixed JSON format (structured outputs): found or not found, plus exact quotes.
3. The code searches the document for every quote. A quote that isn't there is dropped. An answer with no real quote left is marked "thrown out" instead of being shown as fact.
4. The table shows each answer with its page number. Click a cell to see the quote highlighted on the page.

## Accuracy rules

1. No verified quote, no answer.
2. "Not found" is a valid answer, and the model is told guessing is worse.
3. The model's own page numbers are ignored. Pages come from where the code found the quote.
4. Signed out, nothing is stored on a server. Documents are sent to the Claude API for the review and not saved by the app, and the last run is kept only in your own browser (IndexedDB), where you can clear it. Signed in, your uploaded PDFs and results are stored in your account (private to you, deleted after the retention period or when you delete them) so you can reopen them. Documents are always sent to the Claude API to be reviewed.

## Evaluation

`npm run eval` runs the contracts checklist on contracts from [CUAD](https://github.com/TheAtticusProject/cuad), a public dataset of 510 commercial contracts with over 13,000 expert labels across 41 clause types (CC BY 4.0). For 12 clause types, it measures:

- precision, recall, and F1 for "does this contract have this clause?"
- the same numbers using the model's claims before the quote check, as a baseline
- how often the verified quote is the right clause (at least half its words are in a labeled span)
- how many quotes and answers the check threw out
- cost and latency per contract

Results (a real run on the first 40 contracts of CUAD's test split, 12 questions each, claude-sonnet-5-5, 2026-11-30): precision 91.4%, recall 88.7%, F1 90.0% after the quote check, at about $0.036 per contract. The quote check threw out 0 answers and 1 quote on this run, and 99.4% of correct "found" answers quoted the labeled clause. Forty contracts is a small sample, so treat these as rough.

Two experiments were run on the same 40 contracts and are shown on the `/eval` page:
- **Tried and reverted:** adding a prompt rule to quote whole sentences across line breaks lowered F1 to 89.0% and led the check to throw out 3 answers, so the prompt was put back.
- **Haiku 5.5 against Sonnet 5.5:** Haiku costs about $0.0025 per contract (14 times cheaper) but its precision is 79.1% against 91.4%, so F1 is 84.5% against 90.0%.

`eval/summary.json` (small, safe to commit) holds the headline run, and the `/eval` page reads it together with `eval/summary-prompt-experiment.json` and `eval/summary-haiku.json`. With no summary file, that page says so instead of showing anything.

## Run it locally

You need Node 20.12 or newer.

```bash
npm install
cp .env.example .env.local   # then add your ANTHROPIC_API_KEY
npm run dev
```

Open http://localhost:3000 and try the PDFs in `samples/` (fictional documents made for the demo).

Accounts, saved reviews and sharing need a free Supabase project and Google sign-in. Without the Supabase variables in `.env.local` the app runs exactly as before, signed out. Set it up with [`docs/SETUP_SUPABASE.md`](docs/SETUP_SUPABASE.md).

To try the interface without an API key, set `VERBATIM_MOCK=1` in `.env.local`. Mock answers come from a keyword matcher, not Claude, and one is invented on purpose so you can see the check reject it.

## Tests

```bash
npm test           # unit tests, no API key needed
npm run test:e2e   # browser tests in mock mode (starts and stops its own server)
scripts/e2e-copy.sh  # the same, from a throwaway copy, if a dev server is already running here
npm run lint && npm run typecheck
npm run db:rls-test   # row level security: a second user cannot touch the first user's data (needs Supabase; never calls Claude)
npm run build && npm run check:bundle   # no secret in the files the browser downloads
```

The end-to-end tests run against the fake model, so they never call Claude. They need Chromium (`npx playwright install chromium`).

## Deploying

[`docs/DEPLOY.md`](docs/DEPLOY.md) is the full path: Vercel variables (which are public and which are server only), sign-in addresses for your domain, the scheduled deletion job, making your own account the owner for the `/admin` dashboard, spending limits, and a checklist to run before launch.

## Deploying a public demo (no accounts)

Set `VERBATIM_DEMO=1` (and your `ANTHROPIC_API_KEY`) on the host. In demo mode:

- Only the two sample documents can be reviewed. The server refuses uploads, and a sample is chosen by name from a fixed list, never by path.
- Each visitor (by IP) gets a few reviews per hour, and all visitors together get a daily cap. Defaults are 6 per hour and 100 per day. Change them with `VERBATIM_RATE_PER_IP`, `VERBATIM_RATE_WINDOW_MIN` and `VERBATIM_DAILY_CAP` (see `.env.example`).
- A banner says it is a demo, and uploads show a short note instead of a drop zone.

The limits are counted in server memory. On serverless hosting every instance keeps its own counters and a restart resets them, so treat them as a guard rail, not a hard cap, and also set a spend limit in the Anthropic console. The visitor's address comes from the `x-forwarded-for` header, which is trustworthy when the host sets it (as Vercel does).

## Run the evaluation

```bash
mkdir -p eval/data
curl -L -o eval/data/data.zip https://github.com/TheAtticusProject/cuad/raw/main/data.zip
unzip eval/data/data.zip -d eval/data
npm run eval -- --limit 10
```

This calls the Claude API and costs money. The script prints the actual cost when it finishes. `--mock --file eval/fixtures/cuad-mini.json` runs a free dry run on two fake contracts.

Other options: `--offset 10` to take the next contracts, `--model claude-opus-5-5` to compare models, `--effort low|medium|high`, `--max-chars 200000` to skip very long contracts.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the web app |
| `npm test` | Runs the tests (no API key needed) |
| `npm run eval` | Scores the contracts checklist on CUAD |
| `npm run typecheck` | Type checks the project |
| `npm run test:e2e` | Browser tests against the fake model (no API cost) |
| `npm run db:migrate` | Applies the database migrations in `supabase/migrations/` |
| `npm run db:rls-test` | Checks row level security with two throwaway users |
| `npm run check:bundle` | After a build, fails if a secret is in the browser files |

## Stack

Next.js (App Router, TypeScript, Tailwind), Claude API with structured outputs, unpdf for PDF text, Supabase (Postgres with row level security, Google sign-in, private file storage), zod for validation, Playwright for browser tests, Node's built-in test runner.
