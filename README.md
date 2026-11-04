# Verbatim

Upload documents, pick or write a checklist, and get a table of answers. Every answer comes with a quote, and the code checks that the quote really appears in the document. If it doesn't, the answer is thrown out.

Works for any kind of document. It ships with checklists for contracts, privacy policies, ML research papers, and apartment leases, and you can write your own questions.

**Not legal advice.** Always read the quoted passage yourself.

## How it works

1. The PDF is turned into text, one string per page.
2. Claude reads the text and the checklist and answers in a fixed JSON format (structured outputs): found or not found, plus exact quotes.
3. The code searches the document for every quote. A quote that isn't there is dropped. An answer with no real quote left is marked "thrown out" instead of being shown as fact.
4. The table shows each answer with its page number. Click a cell to see the quote highlighted on the page.

## Accuracy rules

1. No verified quote, no answer.
2. "Not found" is a valid answer, and the model is told guessing is worse.
3. The model's own page numbers are ignored. Pages come from where the code found the quote.
4. Read-only. Nothing is stored. Documents are sent to the Claude API for the review and not saved by the app.

## Evaluation

`npm run eval` runs the contracts checklist on contracts from [CUAD](https://github.com/TheAtticusProject/cuad), a public dataset of 510 commercial contracts with over 13,000 expert labels across 41 clause types (CC BY 4.0). For 12 clause types, it measures:

- precision, recall, and F1 for "does this contract have this clause?"
- the same numbers using the model's claims before the quote check, as a baseline
- how often the verified quote is the right clause (at least half its words are in a labeled span)
- how many quotes and answers the check threw out
- cost and latency per contract

Results: not run yet.

## Run it locally

You need Node 20.12 or newer.

```bash
npm install
cp .env.example .env.local   # then add your ANTHROPIC_API_KEY
npm run dev
```

Open http://localhost:3000 and try the PDFs in `samples/` (fictional documents made for the demo).

To try the interface without an API key, set `VERBATIM_MOCK=1` in `.env.local`. Mock answers come from a keyword matcher, not Claude, and one is invented on purpose so you can see the check reject it.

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

## Stack

Next.js (App Router, TypeScript, Tailwind), Claude API with structured outputs, unpdf for PDF text, zod for validation, Node's built-in test runner.
