# Verbatim

Upload documents, pick or write a checklist, and get a table of answers. Every answer comes with a quote, and the code checks that the quote really appears in the document. If it doesn't, the answer is thrown out.

Works on any PDF with a text layer, such as a contract or a research paper. It ships with checklists for contracts, privacy policies, ML research papers, and apartment leases, and you can write your own questions.

**Not legal advice.** Always read the quoted passage yourself.

<!-- LIVE LINK: add after deploy -->

![Results beside the document viewer, with the answer's quote highlighted in the PDF](docs/screenshots/detail-readme-1440-light.png)

## Why not just ask a chatbot?

- It runs one checklist across many documents and gives you one table, so you compare answers side by side instead of reading separate replies.
- Every quote is checked against the document's text in code. A quote that isn't in the document is dropped, so a quote you see is a real passage.
- The page number comes from where the code found the quote, not from the model.
- Its accuracy is measured on contracts that lawyers labeled, and the results are below, not assumed.

## What you can do

- Try a sample research paper, contract or privacy policy in one click, or review your own PDFs, several at a time. The paper sample is a real, openly licensed arXiv paper, and the other two are fictional.
- See each answer next to its exact quote and page number, with the quote highlighted on the page.
- Read the verdict on every answer: verified, not in the document, or thrown out because no real quote backed it up. The three counts at the top also work as filters.
- Ask a new question at any time. Only the new question is sent to the model, and it is asked of every document.
- Start from a template or write your own checklist, then save it, import or export it, or share it as a link. The research paper template screens a paper for its data, code, validation, evaluation, compute and limitations.
- Put two to four documents side by side. Words that are missing from the other documents' quotes are underlined, and the view never says which answer is better.
- Export the results as CSV, JSON, or a printable report.
- Sign in with Google, where the site has accounts turned on, to keep your reviews, reopen them later with the PDF, share a read-only link you can revoke, and download or delete your data from Settings.

Keyboard shortcuts and the command palette (Ctrl+K, or Cmd+K on a Mac) are listed under Help in the app.

| The command palette | Compare two documents |
| --- | --- |
| ![The command palette filtering to the answers about renewal](docs/screenshots/palette-readme-1440-light.png) | ![Two documents side by side, quotes lined up](docs/screenshots/compare-readme-1440-light.png) |

| The quote check, with its timeline | On a phone |
| --- | --- |
| ![The replay with a scrubbable timeline](docs/screenshots/replay-readme-1440-dark.png) | ![The results on a narrow screen](docs/screenshots/results-readme-390-light.png) |

The in-app explainer is at `/how-it-works`, and [`docs/HOW_IT_WORKS.md`](docs/HOW_IT_WORKS.md) has the architecture and the decisions behind it.

## How it works

1. The PDF is turned into text, one piece per page.
2. Claude reads the text and the checklist and answers each question in a fixed format: found or not found, plus exact quotes.
3. The code searches the document for every quote, ignoring capitalization, spacing, and quote and dash styles. A quote that isn't there is dropped. An answer with no real quote left is marked "thrown out" instead of being shown as fact.
4. The table shows each answer with its page number. Click a cell to see the quote highlighted on the page.

## Accuracy rules

1. No verified quote, no answer.
2. "Not found" is a valid answer, and the model is told that guessing is worse.
3. The model's own page numbers are ignored. Pages come from where the code found the quote.

## Privacy

- Signed out, nothing is stored on a server. Your document is sent to the Claude API to be reviewed, and the app does not keep it. The last run stays in your own browser, and you can clear it.
- Signed in, your PDFs, extracted text and answers are stored in your account. Every table has row level security, so you can only read your own rows, and the PDFs sit in a private storage bucket.
- Stored PDFs and results are deleted after 30 days by default, or sooner if you delete a review. Settings can download everything or delete your account and all of it.

## Evaluation

`npm run eval` runs the contracts checklist on contracts from [CUAD](https://github.com/TheAtticusProject/cuad), a public dataset of 510 commercial contracts with expert labels for 41 clause types (CC BY 4.0). For 12 of those clause types it measures precision, recall and F1 for "does this contract have this clause?", how often the quote is the right clause, how many answers and quotes the check threw out, and the cost per contract. It scores each run twice: on what the model claimed, and on what is left after the quote check.

Results from real runs on 40 contracts from CUAD's test file (the first 40 by title that are under 200,000 characters), 12 questions each, scored after the quote check (2026-11-30 and 2026-12-01):

| | Sonnet 5.5 | Haiku 5.5 |
| --- | --- | --- |
| Precision | 91.4% | 79.1% |
| Recall | 88.7% | 90.7% |
| F1 | 90.0% | 84.5% |
| Quoted the right clause | 99.4% | 97.3% |
| Answers thrown out | 0 | 2 |
| Cost per contract | $0.0363 | $0.0025 |

"Quoted the right clause" is measured on the correct "found" answers: at least half the words of the quote must sit inside a span the lawyers labeled.

Haiku costs much less per contract but is less precise, so Verbatim uses Sonnet by default. Most mistakes were judgment calls, not invented quotes. After the check, Sonnet still had 17 false positives and Haiku had 49, which are answers marked "found" where the lawyers labeled no such clause. Each came with a quote that really is in the contract. The check itself dropped only 1 quote for Sonnet and 3 for Haiku. Adding a prompt rule to quote whole sentences across line breaks was tried and reverted, because F1 fell from 90.0% to 89.0% and the check threw out 3 answers instead of none.

Forty contracts is a small sample, so treat these numbers as rough. The Accuracy page (`/eval`) shows all of this, including the claim-only numbers, from the small summary files in `eval/`.

## Limitations

- Scanned PDFs with no text layer can't be reviewed. The app says so and does not guess.
- By default a file can be up to 20 MB and 60 pages, and a signed-in account can review 10 documents a day. These are settings, and there is a hard cap of 1,500,000 characters of text per document.
- The evaluation covers 12 clause types on 40 contracts, and nothing else. Research papers, privacy policies and leases have not been measured, so the numbers above say nothing about them.
- A verified quote proves the quote is in the document, not that the answer is right. Most errors are judgment calls about whether a real passage answers the question, so read the quote.

## Run it locally

You need Node 20.12 or newer.

```bash
npm install
cp .env.example .env.local   # then add your ANTHROPIC_API_KEY
npm run dev
```

Open http://localhost:3000 and try the PDFs in `samples/`. The contract and the privacy policy are fictional documents made for the demo. The research paper is a real one under an open license, credited in [`samples/CREDITS.md`](samples/CREDITS.md).

To try the interface without an API key, set `VERBATIM_MOCK=1` in `.env.local`. Mock answers come from a keyword matcher, not Claude, and one is invented on purpose so you can see the check reject it.

Accounts, saved reviews and sharing need a free Supabase project and Google sign-in, set up with [`docs/SETUP_SUPABASE.md`](docs/SETUP_SUPABASE.md). Without the Supabase variables the app runs signed out and anyone can upload. With them, running anything through the model needs sign-in: signed-out visitors can look at the samples' saved results, and a note tells them to sign in to run one live.

## Run the evaluation

```bash
mkdir -p eval/data
curl -L -o eval/data/data.zip https://github.com/TheAtticusProject/cuad/raw/main/data.zip
unzip eval/data/data.zip -d eval/data
npm run eval -- --limit 10 --max-cost 2
```

This calls the Claude API and costs money. `--max-cost` stops the run before the next contract once the total would pass that many dollars, and the script prints the real cost when it finishes. `npm run eval -- --mock --file eval/fixtures/cuad-mini.json` is a free dry run on two fake contracts. [`docs/HOW_IT_WORKS.md`](docs/HOW_IT_WORKS.md#the-evaluation) lists the other options.

## Tests

```bash
npm test                  # unit tests, no API key needed
npm run test:e2e          # browser tests against the fake model, no API cost
npm run lint && npm run typecheck
```

The browser tests need Chromium (`npx playwright install chromium`). The rest of the checks, such as the database security test and the secrets scan, are listed in [`docs/HOW_IT_WORKS.md`](docs/HOW_IT_WORKS.md#testing-and-checks).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the web app |
| `npm test` | Runs the unit tests (no API key needed) |
| `npm run test:e2e` | Browser tests against the fake model (no API cost) |
| `npm run eval` | Scores the contracts checklist on CUAD |
| `npm run typecheck` | Type checks the project |
| `npm run db:migrate` | Applies the database migrations in `supabase/migrations/` |
| `npm run db:rls-test` | Checks row level security with two throwaway users |
| `npm run check:bundle` | After a build, fails if a secret is in the browser files |

## Deploying

[`docs/DEPLOY.md`](docs/DEPLOY.md) covers everything: the Vercel variables (which are public and which stay on the server), sign-in addresses for your domain, the scheduled deletion job, making your own account the owner for the `/admin` dashboard, spending limits, a samples-only public demo mode, and a checklist to run before launch.

## Project structure

| File | Purpose |
| --- | --- |
| `src/lib/pdf.ts` | Turns a PDF into one string of text per page. |
| `src/lib/model.ts` | The prompt, the answer format, and the Claude API call. |
| `src/lib/verify.ts` | The quote check: finds each quote in the text and returns its page. |
| `src/lib/review.ts` | Reviews one document: calls the model, checks every quote, records tokens and cost. |
| `src/lib/readout.ts` | The one-line match details under a verified quote. |
| `src/lib/templates.ts` | The ready-made checklists. |
| `src/lib/pricing.ts` | Price per million tokens for each model, used to work out cost. |
| `src/lib/mock.ts` | A fake keyword model, for trying the app without an API key. |
| `src/app/api/review/route.ts` | The review route: one PDF per request, with progress streamed back. |
| `supabase/migrations/` | The database: tables, row level security, the daily-limit function, the private PDF bucket. |
| `eval/cuad.ts` | Loads CUAD and computes the scores. |
| `eval/run-cuad.ts` | The evaluation command (`npm run eval`). |
| `scripts/rls-test.ts` | Checks that one user cannot read or change another user's data. |
| `tests/`, `e2e/` | Unit tests, and browser tests that run against the fake model. |

## Stack

Next.js (App Router, TypeScript, Tailwind), the Claude API with structured outputs, unpdf for reading PDFs, Supabase (Postgres with row level security, Google sign-in, private file storage), zod for validation, Playwright for browser tests, and Node's built-in test runner.
