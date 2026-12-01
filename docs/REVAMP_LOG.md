# Verbatim revamp log

Working notes for the revamp described in `docs/REVAMP_BRIEF.md`. The plan comes first, then one entry per phase with what was done, what was skipped, and what to check.

## Ground rules I am working under

- `src/lib/verify.ts` and the scoring in `eval/cuad.ts` are protected. New features call them and never edit them.
- No API money. Every dev server, screenshot, and smoke test runs with `VERBATIM_MOCK=1` **and** an empty `ANTHROPIC_API_KEY` in the process environment. Next.js does not override variables that are already set, so even if `.env.local` has a real key, nothing can reach Claude.
- `npm test`, `npm run lint`, and `npm run typecheck` before every commit. No co-author lines.
- One dev server at a time (8 GB machine). Each screenshot session starts the server, takes the shots, and stops it.

## Architecture plan

**Design tokens.** All colors live as CSS variables in `globals.css` (`--paper`, `--surface`, `--ink`, `--ink-muted`, `--line`, `--verified`, `--thrown`, `--absent`, `--focus`, and soft variants). Tailwind v4 maps them with `@theme inline`, so components use classes like `bg-paper` and `text-verified` and never hard-coded colors. Dark mode swaps the variables: `[data-theme=dark]` on `<html>`, or the system preference when no choice is saved. Because the variables swap, components need no `dark:` classes.

**Theme choice.** An inline script in `<head>` reads the saved theme (inside try/catch) before paint, so there is no flash. The toggle cycles light, dark, and system.

**Fonts.** Fraunces (serif, for headings and the wordmark) and IBM Plex Sans (UI), through `next/font/google`, which self-hosts them at build time. Tabular numbers for every count and cost.

**Components.**
- `src/components/ui/`: Button, Badge, Card, Tabs, Tooltip, Dialog (native `<dialog>`, which gives focus trapping and Esc for free), Toast (provider plus an `aria-live` region), Skeleton, EmptyState, Kbd, QuoteMark, Wordmark, ThemeToggle.
- `src/components/review/`: the feature components (ChecklistPanel, UploadPanel, ResultsTable, AnswerCell, DetailPanel, PdfPage, TextPage, ReplayPanel, and so on), plus a `useReviewSession` hook that owns the run state. `ReviewApp.tsx` becomes a thin shell.

**Pure logic in `src/lib/`, each with tests:**
- `summary.ts`: per-document counts, filters, and search.
- `grid-nav.ts`: arrow-key movement in the results grid.
- `answer-nav.ts`: previous and next answer, with "skip not in document".
- `replay.ts`: replay steps built from a real `DocumentReview`.
- `checklist-io.ts`: the checklist schema, shared by the server route and the import, export, and share features, plus URL-hash encoding.
- `doc-type.ts`: a keyword hint for whether a document matches the chosen checklist.
- `queue.ts`: which documents to start next, at most 2 running at a time.
- `ratelimit.ts`: per-IP limit and daily cap, with an injectable clock.
- `storage.ts`: localStorage and sessionStorage wrapped in try/catch.
- `report.ts`: JSON export and printable-report data.
- `eval-summary.ts`: the small committed eval summary file.

**Real stages (Phase 6).** Today `/api/review` does everything in one response, so the browser can't know when each stage finishes. I will make it stream newline-delimited JSON events: `extracting`, then `waiting` (text extracted, model called), then `checking` (model answered, quotes being checked), then `done` with the review. The UI advances a stage only when the matching event arrives, with no timers and no percentages. Mock mode labels the waiting stage "Waiting for the mock model", not "Claude".

**Cancel.** An AbortController on the fetch. The server passes `request.signal` into the Anthropic call, so cancelling also stops a real model request (and its cost). `ModelClient.review` gets an optional `signal`.

**Mock-only test hooks.** In mock mode only: an optional delay (`VERBATIM_MOCK_DELAY_MS`, so the stages are visible) and a simulated failure for files whose name contains `fail` (for the 5-document batch check in Phase 8). Neither exists outside mock mode.

**Page count before running (Phase 8) and the checklist hint (Phase 7).** A new `/api/inspect` route extracts the text on the server (free, no Claude call) and returns the page count and a document-type guess. This avoids loading pdf.js in the browser before it's needed. It is disabled in demo mode, where uploads are off.

**Runtime config.** With `cacheComponents` on, the home page is prerendered at build time, so reading `process.env` there would bake mock and demo mode into the build. Instead, a tiny `GET /api/config` returns `{ mock, demo }` at request time.

**Demo mode (Phase 10).** With `VERBATIM_DEMO=1`, `/api/review` refuses uploaded files. The client sends a sample name instead, and the server loads that sample from the existing allowlist. On top of that: a per-IP rate limit and a daily cap, both in memory, with comments explaining that serverless instances each keep their own counters.

**Eval page (Phase 9).** `eval/run-cuad.ts` also writes `eval/summary.json`, a small committable file built from the existing `score()` output with no new scoring. `/eval` reads it in a cached server helper and shows an empty state when it's missing. There are no real results yet, so the empty state is what will show.

**Replay (Phase 6).** The replay draws each page as lines of the real extracted text, so it doesn't depend on pdf.js. `buildReplay(review, pages)` turns the verified quotes into "walk to page P, line L, spin a highlight" steps, using `locateQuote`, which finds the same match `verify.ts` found. Dropped quotes become "search every page, then a red cross", with the real reason from `DocumentIndex.check()` (not in the document, too short, or uses "..."). The spider only animates those steps.

## Phase plan

| Phase | Main files | Risks |
| --- | --- | --- |
| 1 Foundations | `globals.css`, `layout.tsx`, `icon.svg`, `components/ui/*`, split `ReviewApp.tsx` | A behavior change hidden in the split. I'll keep the logic identical and only move it. |
| 2 Onboarding | `Hero`, `HowCheckWorks` (small diagram), `FirstHint`, `ShortcutsDialog`, `HelpMenu` | The hint arrow pointing at a cell inside a scrolling table. It anchors to the cell element itself. |
| 3 Workspace | `Workspace`, `AppHeader`, `ScrollHint`, a mobile sheet | Width at 1440 with the left panel, table, and viewer side by side. The left panel collapses. |
| 4 Results | `AnswerCell`, `ResultsTable`, `MatrixView`, `summary.ts`, `grid-nav.ts` | Search must never surface the explanation of a thrown-out answer. |
| 5 Viewer | `PdfPage` (multiple highlights, markers, zoom), `Thumbnails`, `answer-nav.ts` | Keep `locate.ts` behavior and its tests unchanged. |
| 6 Replay | streaming `/api/review`, `review.ts` stage callback, `replay.ts`, `ReplayPanel`, `Spider` | Honesty: every step comes from real data. Reduced motion shows a static list. |
| 7 Checklists | `TemplateGallery`, `ChecklistEditor`, `checklist-io.ts`, `doc-type.ts`, `/api/inspect` | Imports and share links must use the same validation as the server. |
| 8 Running | `useReviewSession` queue, `UploadPanel` drag and drop, `CostPopover`, exports, print report | Keying results by file id instead of name (duplicate names currently collide). |
| 9 Showcase | `/how-it-works`, `/eval`, `eval-summary.ts`, `run-cuad.ts` writes the summary | `cacheComponents` rules for reading a file in a page. |
| 10 Demo mode | `ratelimit.ts`, `/api/review`, `/api/config`, banner, `.env.example`, README | Make sure no code path reaches Claude except a sample in demo mode. |
| 11 Quality | Playwright smoke test (`npm run test:e2e`), viewport sweep, keyboard pass | Memory. One server, headless Chromium only. |
| 12 Docs | `README.md`, `docs/HOW_IT_WORKS.md`, this log, final screenshots | None. |

Dependencies I expect to add: `lucide-react` (icons) and `@playwright/test` (dev only, for screenshots and the smoke test). Drag-to-reorder will use native drag events plus keyboard move buttons rather than a drag library. Animation will be CSS only.

Screenshots: working shots go to `docs/screenshots/work/` (gitignored). A few final ones are committed in Phase 12.

---

## Progress

### Phase 1: Foundations (done)

- **Tokens:** all colors are CSS variables in `globals.css` for the light (paper) and dark (ink) themes, mapped into Tailwind with `@theme inline`. Components contain no hard-coded colors. Even the white of a rendered PDF page is a token (`--sheet`). The type scale uses Tailwind's defaults plus a serif family. Radius and shadow are tokens too.
- **Theme toggle:** cycles system, light, and dark. The choice is saved in localStorage (inside try/catch) and applied by an inline script before paint, so there is no flash.
- **Fonts:** Fraunces (wordmark and headings), IBM Plex Sans (UI), and IBM Plex Mono (keyboard keys), all through `next/font/google`, so they are self-hosted. This replaces the old system-font stack. A build now downloads the fonts once.
- **Wordmark and favicon:** a stylized double quote mark (`QuoteMark`) beside a serif "Verbatim". `app/icon.svg` replaces `favicon.ico`.
- **Base components** in `src/components/ui/`: Button, Badge, Card, Tabs (with arrow-key navigation), Tooltip (hover, focus, and Esc), Dialog (native `<dialog>`), Toast (aria-live), Skeleton, EmptyState, Kbd, ThemeToggle, and a `useReducedMotion` hook.
- **Split:** `ReviewApp.tsx` is now a shell. The state lives in `review/useReviewSession.ts`, and the UI in `ChecklistPanel`, `UploadPanel`, `ResultsSection`, `ResultsTable`, `AnswerCell`, `Legend`, `DetailPanel`, `TextPage`, and `PdfPage`. Behavior is unchanged: same flow, same requests, same states. The only visual addition is an icon per state, so the states don't rely on color alone.
- **New pure modules:** `storage.ts` (safe localStorage and sessionStorage) and `checklist-edit.ts` (slug and cloneTemplate, moved out of the component), each with tests.
- **Tooling:** `@playwright/test` (dev dependency), `scripts/with-mock-server.sh` (one mock server, API key forced empty, always stopped), and `scripts/shots.mjs` (screenshots of the real flow).
- **Looked at:** home and detail at 1440px, light and dark. The PDF highlight lands exactly on the quote in a real browser, which also confirms the Feature 3 positioning.

### Phase 2: First impression and onboarding (done)

- **Hero:** a serif headline, one paragraph on the rule, and three steps with icons (Upload, Ask, Get verified quotes).
- **Two clicks to real results:** the hero's "Try a contract" and "Try a privacy policy" buttons load the sample, switch to the matching checklist, and start the review immediately. Clicking a cell is the second click. I chose this over "load, then press Review" because the brief asks for real results in two clicks. The smaller buttons in the Documents panel still exist and also run immediately (same session action).
- **"How the quote check works":** a three-panel example (the model answers, the code searches, kept or thrown out) using real wording from the sample contract, labeled as an example. It links to `/how-it-works`, which arrives in Phase 9.
- **First-time hint:** a callout with an arrow, fixed to the viewport and following the first verified cell. It disappears on the first cell click or on close, and the dismissal is remembered (storage wrapped). It only shows while that cell is on screen. **Help menu:** keyboard shortcuts, "Show tips again", and a link to the explainer. The menu supports arrow keys and Esc.
- **Shortcuts dialog** on `?` (native dialog). The list lives in `src/lib/shortcuts.ts`, and only working shortcuts are listed. Global shortcuts never fire while typing, which is tested.
- **Decision:** the sample banner says "fictional sample document" so nobody thinks it's a real contract.

### Phase 3: Workspace layout (done)

- **Workspace** (`components/workspace/Workspace.tsx`), shown once results exist. At `lg` and up there are three zones filling the viewport under the header, each scrolling on its own:
  - **Left:** the checklist and documents. It collapses to a labeled rail, and collapses automatically the first time the viewer opens on screens narrower than 1700px.
  - **Middle:** the results table, with a sticky header row and a sticky document column.
  - **Right:** the viewer, beside the table.
  At 1440px you can click through every answer without scrolling the page.
- **Narrow screens:** the setup becomes a disclosure, and the viewer opens as a full-screen sheet with "Back to results". Esc also closes it, and the page behind doesn't scroll.
- **Sticky header** with the wordmark, run status ("Reviewing 2 of 5", "5 reviewed, 1 failed"), cost so far ("Mock run, no API cost" in mock mode), help, and the theme toggle. The logic is in `src/lib/run-status.ts`, with tests. Only finished documents count toward cost and tokens.
- **ScrollHint:** a fade and an arrow on whichever side has hidden columns. Clicking it scrolls. The arrow pulses twice, and not at all under reduced motion. Question headers wrap.
- **Checked:** the first-time hint now appears and points at the first verified cell, because the table is in view. Screenshots taken at 1440 and 390, light and dark.
- **Follow-up for Phase 4:** at 390px the table shows only one question at a time, so I'll add a stacked list view for narrow screens.

### Phase 4: Results table and answer cells (done)

- **Cells** (`AnswerCell`): pointer cursor, a 1px hover lift (none under reduced motion), a "View in PDF →" or "See details →" label on hover and keyboard focus, and a ring plus `aria-pressed` when selected. All cells have the same height, so rows line up.
  - **Verified:** a "Verified · p. N" check badge, a two-line serif quote preview, and the one-line explanation.
  - **Not in document:** a dashed border, an empty-circle icon, and the explanation in a muted style.
  - **Thrown out:** a triangle icon, a hatched warning background, and "Quote not found in document", with no explanation.
  The states differ in shape and icon, not just color.
- **Row headers:** the document name, page count, and three chips ("5 found", "6 not in doc", "1 thrown out"). The full sentence is available to screen readers.
- **Filters:** All / Found / Not in document / Thrown out tabs, each with a count, plus a search box (`/` focuses it, Esc clears it). While filtering, questions with no match are hidden, and non-matching cells in the remaining columns are shown faintly and skipped by the keyboard. Question numbers keep their original numbering.
  - **Decision:** search covers verified quotes and the explanations of found and not-in-document answers. It never matches a thrown-out answer's explanation or its rejected quotes (`searchableText`, tested), so search can't surface unverified claims.
- **Matrix view:** documents by questions as squares, each with an icon as well as a color. Each square has a tooltip ("Q3: ... Found, page 1.") and opens the viewer on click. Tooltips are now fixed to the viewport, so scroll containers never clip them.
- **Keyboard:** roving tabindex. Arrow keys move between cells, Home and End go to the ends of a row, Enter opens. Empty and filtered-out cells are skipped (`src/lib/grid-nav.ts`, tested). I checked this in a real browser: arrows, End, Enter opens the viewer, Esc closes it, `/` focuses search, and `?` opens the shortcuts dialog.
- **Narrow screens:** a stacked list (one card per document, questions down the card) replaces the wide table. The matrix toggle works there too.
- **New pure logic with tests:** `summary.ts` (counts, filters, search, visible columns) and `grid-nav.ts`.

### Phase 5: Document viewer (done)

- **Viewer** (`review/PdfViewer.tsx`, replaces `PdfPage.tsx`): every page in one scrolling stack, drawn only when near the view. A thumbnail rail (hidden under 640px) shows a count badge on pages that have highlights. Zoom 50% to 300% and Fit.
- **Highlights:** all verified quotes in the document are drawn, each with a numbered marker matching its question. The selected question is stronger (ring). Only `found` answers produce highlights (`src/lib/highlights.ts`, tested), so a thrown-out answer never gets one.
- **Two-way linking:** clicking a highlight or marker selects that answer in the table and viewer. Selecting scrolls to the first highlight and pulses it once (no pulse under reduced motion).
- **Stepping:** Previous / Next buttons, "n of m", and a "Skip Not in document" checkbox (`src/lib/answer-nav.ts`, tested). Left and right arrow keys work while focus is inside the viewer.
- **Thrown-out quotes** are listed under the viewer, crossed out, with "Searched the whole document. This text isn't in it." The Extracted text tab is the fallback.
- **Quote location is unchanged:** `locate.ts` and `verify.ts` were not touched.
- **Looked at:** open, Next twice, click a marker, and zoom, at 1440 and 390 in light and dark.
- **Check:** the arrow keys do not move focus into the viewer on open (so the table's own arrow keys keep working). Click the viewer first. Also, markers sit over the first word of a quote and can cover a little text.

### Phase 6: Verification replay (done)

- **Real stages:** `/api/review` now streams one JSON event per line: `extracting`, `waiting` (model called), `checking` (model answered, quotes being checked), then `done` with the review, or `error`. The page moves a stage only when its event arrives (`StageTrack`, `src/lib/stages.ts`, tested). No timers, no percentages. Mock mode says "Waiting for the mock model" instead of Claude. Problems with the request itself (bad file, bad checklist) are still plain JSON errors with a status code. An unreadable PDF is now an `error` event in the stream.
- **Reading state:** while a document is running its row shows the real PDF pages with a scan line that moves only during the `waiting` stage, labeled "Claude is reading the document". No scan line under reduced motion, and the words say the same thing. There is no progress bar, and the panel says why.
- **Replay** (`ReplayPanel`, `src/lib/replay.ts`, tested): a "Replay the quote check" button on each finished document opens a dialog. A small spider walks the document page by page. Each quote the model gave goes to the line where `locateQuote` finds it, with a highlight and "Verified on page N". A thrown-out quote searches every page and gets a cross with the real reason from `DocumentIndex.check()`: not in the document, too short, or uses an ellipsis. For the last two the code never searches, so the replay doesn't pretend to either. Play, pause, 1x or 2x, skip to summary, replay again, and a ledger of results. Under reduced motion there is no player, only the list.
- **Never runs on its own.** It only runs when you press Play.
- **Plumbing:** `ModelClient.review` takes an optional `AbortSignal`, passed through to the Anthropic call (used for cancel in Phase 8). Mock-only hooks: `VERBATIM_MOCK_DELAY_MS` (delay) and any file name containing "fail" gives a simulated failure.
- **Looked at:** running state, replay mid-play, replay summary, at 1440 and 390 in light and dark, plus reduced motion. I fixed a real bug from the first look: the page card used the app's light text color on the always-white sheet in dark mode.
- **Check:** a quote that wraps over several lines is highlighted only on its first line in the replay. A review stores verified and dropped quotes separately, so within one question verified quotes come first, then dropped ones, which may not be the order the model wrote them.

### Phase 7: Checklists (done)

- **Template gallery:** a "Templates" button opens cards for Contracts (12), Privacy policies (7), ML research papers (5) and Leases (7), each with its question count, plus your saved checklists. Leases already existed as a template.
- **Editor** (`ChecklistPanel`): inline editing, drag to reorder with the grip (native drag events), or focus the grip and use the arrow keys (up and down buttons also appear with the guidance field). Delete shows a toast with Undo, and Undo puts the question back where it was. Optional guidance per question (the model prompt already uses `guidance`). At 25 questions the Add box is disabled and says why.
- **Save, import, export, share:** Save keeps a named checklist in localStorage (all reads and writes wrapped, entries re-validated on read, up to 20, same name replaces). Export downloads JSON. Import validates the file. Share link copies `#c=...` (the checklist, base64url in the hash). Opening one validates it, shows a toast, and removes the hash. All four use one schema (`src/lib/checklist-io.ts`), which the server route now uses too, so the server and the browser cannot disagree about what is valid. Tested, including damaged and oversized links.
- **Mismatch hint:** a new free `/api/inspect` route reads a PDF's text on the server (no Claude call) and returns the page count and a keyword guess at the document type (`src/lib/doc-type.ts`, tested). If the chosen built-in checklist differs from the guess, a note appears with a "Switch checklist" button. It is a hint and never blocks a run. Edited or custom checklists get no hint.
- **Also:** the page count (or "no text") now shows next to each chosen file. That covers part of Phase 8.
- **Fixed from looking:** the guidance button and its textarea had the same accessible name. The button now says "Add guidance for question N".
- **Check:** the guess is keyword based and can be unsure, in which case it says nothing. An edited template keeps its id (so a lightly edited Contracts checklist still gets the contracts hint).

### Phase 8: Running and exporting (done)

- **Upload:** the whole Documents card is a drop zone (highlights while you drag over it). Files are checked before anything is sent (`src/lib/upload.ts`, tested): PDF only, not empty, up to 20 MB, no duplicate names, up to 20 files. Each refusal is a toast with a plain reason, and the good files are still added. Files can be removed one by one. The page count (from the free `/api/inspect` route) shows next to each file before you run. Verified with real synthetic drop events: a PDF is added and a .txt is refused with a toast.
- **Concurrency:** up to 2 documents at a time (`src/lib/queue.ts`, tested). A finished, failed or cancelled document frees its slot. A failed document never blocks the others.
- **Per document:** status in its row, a Cancel button (waiting or running) and Retry or "Run again" (failed or cancelled). Cancelling a running review aborts the request, and the server passes the abort through to the model call (Phase 6). Retry uses the checklist the run started with, so the columns still match.
- **Cost:** the header cost is a button that opens a breakdown by document (input tokens, output tokens, cost, time). In mock mode it says there are no model calls instead of showing zeros as if they were costs.
- **Exports** (one "Export" menu): CSV (existing), JSON with the full results, and a printable report (a print stylesheet; the report is hidden on screen). Both new exports come from one function (`src/lib/report.ts`, tested) that never includes the explanation of a thrown-out answer, and labels its quotes "rejected". The report has each question, its verified quotes with page numbers, a "Not legal advice" note, and the date. It prints black on white in either theme.
- **Toasts:** run finished (with counts), a failed document (with Retry), refused uploads, CSV and JSON downloaded, checklist actions.
- **Looked at:** a 5-document batch in mock mode with one simulated failure (a file named with "fail"), cancel while waiting, the cost popover, the export menu, and the print view, at 1440 and 390 in light and dark.
- **Bug found and fixed from looking:** the Next dev overlay showed "1 Issue". This Next version rejects `new Date()` during render, and I had put one in the report memo. The date is now read only when you print (the `beforeprint` event) or export.
- **Skipped:** results are still keyed by file name, so two files with the same name can't be added (the upload check refuses the second with a message) instead of keying by id.
- **Check:** one run during testing showed an extra "network error" on one document; after the date bug was fixed, repeated 5-document runs had no extra failures. If you ever see one, it is the real error text from the browser.

### Phase 9: Showcase pages (done)

- **`/how-it-works`:** a recruiter-readable page: a four-step pipeline diagram (PDF to text, ask Claude, check every quote, show the result), the three answer states with their icons, exactly what the check does (and the limits), a six-question FAQ (`<details>`), and links to try a sample and to the eval. No numbers appear on it at all. The Phase 2 explainer link now goes somewhere real.
- **`/eval`:** reads `eval/summary.json` through a validated loader (`src/lib/eval-summary-file.ts`). Without a file, or with a damaged or foreign one, it shows an empty state that explains how to make one and warns that a real run costs money. With a file it shows contracts evaluated, cost per contract, quotes thrown out, model and date, and a grouped bar chart of precision, recall and F1 after the quote check vs the model's raw claims, with a table version. There are no real results yet, so the empty state is what you will see.
- **Chart practice:** one 0 to 100% axis, labeled, no 3D, values written on every bar, legend, recessive grid. Colors are the dataviz skill's blue and orange, which I ran through its validator for the light and dark surfaces (they pass for all color-vision types). In light mode the orange is just under 3:1 contrast on the surface, which is why every bar carries its value and there is a table.
- **`eval/run-cuad.ts`** now also writes `eval/summary.json` (small, committable) via `buildEvalSummary`, which only copies numbers out of the existing `score()` result. I did not touch `eval/cuad.ts` or any scoring. Mock runs never write a summary. I ran the free dry run (`--mock`) to check this. Full results still go to the gitignored `eval/results/`.
- **Header:** "How it works" and "Eval" links (from 640px up), and both in the Help menu for small screens.
- **Looked at:** both pages at 1440 and 390 in light and dark, and the chart with a throwaway fixture file kept outside the repo (I pointed the loader at it with a temporary env override, then removed the override because it made the build trace the whole project).
- **Check:** the eval page is built ahead of time, so after you commit a new `eval/summary.json` you need to rebuild or redeploy to see it. On a phone the chart text is small because the chart scales to the width; the table view below it is the readable version.

### Phase 10: Safe public demo mode (done)

- **`VERBATIM_DEMO=1`:** the server refuses any uploaded file (403), and `/api/inspect` is off too. A review takes the name of a sample, which must match the fixed list in `samples.ts`. The path on disk is built from that entry, never from the request (I checked a `../../etc/passwd` name gets a 400). The browser sends the sample name instead of the file when `/api/config` says demo.
- **Limits** (`src/lib/ratelimit.ts`, tested, injectable clock): a sliding per-IP window (default 6 per hour) and a daily cap across everyone (default 100 per UTC day). A refused request uses nothing up, so one IP can't burn the day's cap. Over the limit gives a 429 with `Retry-After` and a plain message. Counted only after the request is valid and just before the model call. Memory is bounded. The comments in the file spell out the limits of in-memory counters on serverless (per instance, reset on restart, header-based IP) and recommend a spend limit in the Anthropic console too.
- **UI:** a banner on the app page in demo mode, and the drop zone is replaced by a short note ("Uploads are turned off in this demo") with the sample buttons still working. Real flow checked in the browser: one click on "Try a contract" gives results in demo mode.
- **Runtime config:** `GET /api/config` returns `{ mock, demo }` per request, because the home page is prerendered and would otherwise bake in the build machine's settings.
- **Docs:** `.env.example` and the README document `VERBATIM_DEMO`, `VERBATIM_RATE_PER_IP`, `VERBATIM_RATE_WINDOW_MIN`, `VERBATIM_DAILY_CAP`.
- **Checked with curl (mock model, no API cost):** upload refused 403, bad sample name 400, two reviews allowed then the third refused 429 with a message.
- **Found from looking:** the banner made the three-zone workspace taller than the screen at 1440. The banner now reports its height in a CSS variable and the workspace subtracts it.
- **Check before deploying:** set `ANTHROPIC_API_KEY` and `VERBATIM_DEMO=1` on the host, and a spend limit in the Anthropic console. I have not deployed anything, and I made no real model calls.

### Phase 11: Quality pass (done)

- **E2E smoke tests:** `npm run test:e2e` (Playwright, config in `playwright.config.ts`, specs in `e2e/`, separate from `npm test`). It starts its own mock-mode dev server on port 3101 with an empty API key and stops it afterwards. Five tests: (1) the main flow: Try a contract, results with all three states, open a cell and see the highlight, step with Next, see a thrown-out quote listed in the viewer, Esc, export CSV; (2) a thrown-out cell never shows the invented answer's explanation; (3) keyboard only: Enter on the sample button, Tab to a result cell, Enter, Next by keyboard, Esc; (4) the How it works and Eval pages load (Eval shows its empty state or real results); (5) cancel a running document, then run it again.
- **States:** added a friendly error page (`app/error.tsx`) and a not-found page, and a skeleton for the viewer while the PDF loads. Existing: empty filter results, the Eval empty state, the sample loading state, per-document error, retry and cancelled states, and the text fallback if a PDF can't render.
- **Sweep:** home, results, detail and matrix at 1440, 1024, 768 and 390 in light and dark, and running and detail with reduced motion (no scan line, no pulse). The layouts hold. At 1024 the middle zone is narrow when the viewer is open, which is expected.
- **Bugs found and fixed from looking:** (1) on wide screens the Cancel button of a running document sat past the right edge of the 12-column row, out of view. It now sits next to the status, and a test checks it is on screen. (2) `/api/config` was prerendered at build time, which would have baked mock and demo settings into a deployed app. It is now per-request, and I confirmed that with a production build started with `VERBATIM_DEMO=1`. (3) The Eval loader's env path override made the build trace the whole project, so I removed the override.
- **Build:** `npm run build` succeeds with no warnings.
- **Keyboard:** Tab order, Enter and Esc work through the main flow. The left and right arrow keys step through answers only while focus is inside the viewer (noted in Phase 5).
- **Check:** the e2e tests need Chromium (`npx playwright install chromium` if it is missing) and take about 20 seconds.

### Phase 12: Docs (done)

- **README:** a short pitch, three screenshots (results with the viewer, the replay, the phone layout, all in `docs/screenshots/`), what you can do, how to run, tests, and how demo mode works. It links to `/how-it-works` and `docs/HOW_IT_WORKS.md`.
- **`docs/HOW_IT_WORKS.md`:** updated file table, a new "How the app is put together" section (streamed stages, cancel, the viewer, the replay's sequencing, the scheduler, the checklist schema, demo mode), and new interview questions.
- **Screenshots:** the dev-only Next badge is hidden in the screenshot script so the committed ones are clean.

---

# Final summary

## What is done

| Phase | Status |
| --- | --- |
| 1 Foundations | Done (earlier) |
| 2 First impression and onboarding | Done (earlier) |
| 3 Workspace layout | Done (earlier) |
| 4 Results table and answer cells | Done (earlier) |
| 5 Document viewer | Done: multi-page viewer, thumbnails, zoom, numbered highlights, two-way linking, Previous and Next |
| 6 Verification replay | Done: real streamed stages, reading state, the spider replay |
| 7 Checklists | Done: gallery, editor, save, import, export, share link, mismatch hint |
| 8 Running and exporting | Done: drag and drop, two at a time, cancel, retry, cost breakdown, CSV, JSON, printable report |
| 9 Showcase pages | Done: `/how-it-works`, `/eval` (empty state until a real run is committed) |
| 10 Safe demo mode | Done: samples only, rate limit, daily cap, banner, docs |
| 11 Quality pass | Done: Playwright smoke tests, error and not-found pages, viewport sweep, build |
| 12 Docs | Done |

## What is skipped or partial

- **Optional extras** (prompt change for whole-sentence quotes, side-by-side comparison, "copy as citation"): not started. The prompt change would alter eval results, so I left it for you to decide.
- **Results are keyed by file name**, not an id. Two files with the same name can't be added (the second is refused with a message).
- **Replay detail:** a quote that wraps over several lines is highlighted on its first line only, and within one question verified quotes are shown before dropped ones, because a review doesn't store the model's original order.
- **Left and right arrow keys** step through answers only while focus is in the viewer, so the results grid's own arrow keys keep working.
- **No real eval has been run** (it costs money, so I did not run one). `/eval` shows its empty state. I ran only the free `--mock` dry run, which writes no summary.
- **Nothing was deployed.** Demo mode is tested with curl and the browser against the mock model only.

## Rules I kept to

- `src/lib/verify.ts` and `eval/cuad.ts` are unchanged from `main`. `eval/run-cuad.ts` only gained code that writes the summary file from the existing `score()` result.
- No real Claude calls anywhere: every server I started had `VERBATIM_MOCK=1` and an empty `ANTHROPIC_API_KEY`.
- No em dashes in the app, README, docs or templates (grepped). No co-author lines in any commit.
- One dev server at a time, and each was stopped. Tests, lint, typecheck and build pass.

## New dependencies

- `lucide-react`: the icon set used across the interface (added in Phase 1).
- `@playwright/test` (dev only): screenshots for reviewing the design, and the `npm run test:e2e` smoke tests.

No others. Drag to reorder, popovers, the chart, and the replay are plain code and CSS.

## What to click through in the browser

Run `npm run dev` with `VERBATIM_MOCK=1` in `.env.local` (no key needed).

1. **Landing:** the hero, "Try a contract". Results should appear within a second or two. Check the first-time hint arrow, then click an answer.
2. **Viewer:** the quote is highlighted on the page with a numbered marker. Click another highlight (selects that answer in the table), Next and Previous, the "Skip Not in document" box, zoom and Fit, a thumbnail, and "Extracted text". Click a thrown-out cell: its quote is crossed out under the viewer and no explanation is shown. Esc closes the viewer.
3. **While it runs:** set `VERBATIM_MOCK_DELAY_MS=5000` in `.env.local` and run again. You should see real PDF pages with a scan line, and the stages advancing. Turn on reduced motion in your OS: the scan line goes away.
4. **Replay:** "Replay the quote check" under a document name. Play, Pause, 1x and 2x, Skip to summary, Replay again.
5. **Checklists:** Templates (cards with counts), edit a question, drag the grip (or focus it and use the arrow keys), add guidance, delete one and press Undo in the toast, add questions until the limit message appears. Save, reload, reopen Templates. Export, then Import the same file. Share link, open it in a private window.
6. **Batch:** drop several PDFs (a file with "fail" in its name simulates a failure in mock mode). Two review at a time. Cancel one, Retry the failed one, and open the cost breakdown from the header.
7. **Exports:** Export menu: CSV, JSON, and Printable report (use the print preview and look for the "Not legal advice" note and the date).
8. **Mismatch hint:** choose the privacy sample file while the Contracts checklist is selected.
9. **Pages:** `/how-it-works` and `/eval` (empty state), in light and dark, and on a narrow window. Try a wrong address for the not-found page.
10. **Demo mode:** set `VERBATIM_DEMO=1` and `VERBATIM_RATE_PER_IP=2`, restart. The banner shows, uploads are off, samples work, and the third review gives a friendly limit message.
11. **Keyboard:** Tab through the main flow, `?` for shortcuts, `/` to search, Esc to close things.

## Decisions for you

- **Run the real eval?** One run (`npm run eval -- --limit 10`) costs money and fills `/eval`. It is the single most useful thing for the recruiter audience.
- **Quote prompt change** (whole sentences or clauses): would change eval numbers, so decide before running the eval.
- **Demo limits:** the defaults (6 per visitor per hour, 100 per day) are guesses. Also set a spend limit in the Anthropic console before deploying.
- **Key results by file id** if you expect users to upload same-named files from different folders.

---

# Design v2

Working notes for `docs/DESIGN_V2_BRIEF.md`. Direction chosen after the Phase 0 prototypes: **B, Instrument**. The prototypes' screenshots are kept in `docs/screenshots/lab/`; the `/lab` routes, A, C and `roughjs` are gone.

## Phase 1: Instrument direction applied everywhere (done)

- **Tokens and type:** flat paper, hairline rules, one blue (`--verified`) for everything verified, orange only for "thrown out". Radii are 1 to 4px and shadows are gone except on floating panels. Archivo (variable width, set wide for headings) and Spline Sans Mono (labels, numbers, readouts) replace Fraunces and Plex. New wordmark and favicon: a page with a highlighted line in its margin.
- **Highlights are drawn behind the text.** The page canvas is multiplied over a tint layer, so white paper shows the tint and black glyphs stay black. Nothing is filled or outlined over text. Tints on the always-white page: 10% (quotes), 17% (hovered row), 24% (selected), all the same blue. Contrast of near-black text on the strongest tint is about 11:1 (computed), so it holds in both themes. The selected quote also gets a marker and a rule in the page's left margin.
- **Markers moved to a left gutter** beside each page, so they never cover text. Markers that would collide are nudged down (`spreadMarkers`, tested).
- **Ledger view** (the new default): one document, one row per question. Verified rows are full strength with the quote as the hero. "Not in document" rows are one muted line. Thrown-out rows are hatched with an icon and never show the model's explanation. The state column is fixed width and never wraps. Table and Matrix views remain for comparing documents.
- **Verification readout** under every verified quote: `Exact match · 14 words · p.2 · lines 1-3 · normalized: curly apostrophe, line break`. Built by `src/lib/readout.ts` from the raw quote and the position `locateQuote` already finds. It reports only what the code knows: the quote was an exact match of the normalized text (true for any verified quote), its word count, pages, extracted-text lines, and which formatting differences were present in the raw text. `verify.ts` is untouched.
- **Counts are the filter**: three large numerals (press to filter, press again to clear), a proportion bar, and a count-up when results arrive (static under reduced motion).
- **Two-way sync:** hovering a row ghost-tints its quote in the PDF and lights its minimap tick, and hovering a quote lights its row. Rows whose quote is currently on screen get a small blue square.
- **Minimap:** page tiles, a tick per verified quote, a draggable window, click to jump, arrow keys, and a tooltip with the question. Only verified quotes have ticks: "not in document" and thrown-out answers have no place in the document, so they get none (the brief asked for ticks colored by state; this is why it isn't).
- **Readout strip** under the counts: real elapsed time per stage (extract, model, check), total, and cost, kept after the run. Times are measured in the browser as each stage event arrives (`src/lib/stage-timings.ts`, tested), so they include the network. Mock runs say "none" for cost.
- **Instrument details:** numbered section labels, registration marks on the ledger panel and the landing panels, a density switch (comfortable or compact, remembered in storage inside try/catch).
- **First screen:** no centered hero. A left-aligned statement and a working copy of the quote check on the sample contract's real text (type any quote; the verdict, readout and highlight come from `DocumentIndex`, `locateQuote` and `buildReadout`, in the browser). How it works and Eval pick up the same style.
- **On a wide screen the viewer now opens by itself** on the first verified answer after a run, so the result and its quote are side by side. Esc closes it. On a phone it waits for a tap.
- **Housekeeping:** `Legend` removed (the count bar replaces it). `.label`, `.reg`, `.hatch` are in `@layer components` so utilities can override them. The e2e mock delay is now 1.5 s so the cancel test is not a race, and `scripts/e2e-copy.sh` runs the suite from a throwaway copy when a dev server is already running in the folder.
- **New tests:** `readout`, `minimap` (marks, window, drag math, marker spreading), `stage-timings`, `margin-notes`.

## Phase 2: Signature interactions (done)

The brief's connector lines are not built, by your choice. Five interactions are production quality, each with mouse, keyboard and a reduced-motion version, and tests for their pure logic.

- **Document minimap** (from Phase 1): click, drag the window, arrow, Home and End keys, pointer events so a stylus or touch drag works. Tooltip with the question on hover. No animation to turn off.
- **Command palette** (Ctrl+K or Cmd+K, also a header button): jump to any answer, filter by state, clear the search, switch view or density, switch checklist, run a sample or the review, cancel, replay the quote check, export, change theme, side notes, shortcuts, tips, How it works, Eval. Forgiving match (`src/lib/fuzzy.ts`: every word must match, substrings beat scattered letters). Native `<dialog>`, `role="combobox"` and `listbox`. On a phone there is no keyboard, so it is the header button only, and that button is hidden under 640px (the Help menu has the other actions).
- **Side notes** (button in the viewer): each verified quote on screen gets a note in the margin, tied to the quote by the same numbered marker as the page margin and by hover emphasis. No arrows. Placement is `placeNotes` (`src/lib/margin-notes.ts`: sorted by position, pushed down to avoid overlap, pulled back up at the bottom; tested). The viewer widens while it is on.
- **Loupe:** toggle or hold Z. It magnifies the page canvas 2.5x under the mouse. It reads pixels only. Mouse and pen only (a finger drag scrolls). On a standard-density screen the magnified text is soft because the canvas has no extra pixels; it is sharper on a retina display. Math is `src/lib/loupe.ts` (tested).
- **Replay timeline:** step back and forward by quote, and a scrubbable timeline with a mark for each quote (blue for found, orange for thrown out). It is a real range input, so arrow keys, Home and End work. Stepping always lands on a real frame of the check (`src/lib/replay-timeline.ts`, tested).
- **Tests:** unit tests for fuzzy search, timeline marks and stepping, and the loupe source rectangle. `e2e/interactions.spec.ts` covers the palette, minimap, side notes, loupe toggle and the replay timeline.

## Phase 3: Features (done)

1. **Ask one more question.** A field under the counts ("Ask another"). It adds the question to the checklist and sends only that question, once per finished document, to the same `/api/review` route with a shorter checklist, so the model prompt and the quote check are unchanged. The new answers are merged into each review (`mergeReview`), and tokens, cost and time add up. If you edit the checklist after a run, a button asks only the unanswered questions (`pendingItems`). Documents whose PDF is no longer in the browser (a restored session without PDFs) are skipped with a message. The e2e test checks the request bodies contain only the new question. Cancellable.
2. **Compare mode** (Compare tab, needs two reviewed documents). Pick two to four documents. Rows are questions, columns are documents, verified quotes side by side. Words that are not in the other documents' quotes are underlined and bold, and each row says "Same text", "Text differs", "Found in some" or "None found". It compares extracted text only (`src/lib/compare.ts`, tested): it never says which answer is better. Punctuation at the edges of a word is ignored, so "days." and "days" are the same word.
3. **Copy as citation.** A button under every verified quote in the viewer, and "Cite" in Compare: `Services Agreement.pdf, p. 2: "..."`. Also the `c` key and a palette command. Falls back to a hidden textarea when the async clipboard is blocked.
4. **Session restore.** The last run (checklist, results with their page text and timings, and the PDFs when they total 12 MB or less) is kept in IndexedDB in this browser only, written after each change (no library, `src/lib/idb.ts`, every call wrapped so it never throws). On load it restores and says so in a toast. "Clear session" is in the results header, the palette, and that toast. If the PDFs were too large the viewer says to add them again. Off in demo mode. What is kept is checked on the way back in (`parseSession`) and anything unexpected reads as "no saved session".
5. **Keyboard-first.** Added `j` and `k` (next and previous answer), `1` `2` `3` (filter by state, again to clear), `a` (focus Ask another), `c` (copy citation), on top of Ctrl+K, `/`, arrows in the ledger and Esc. The shortcuts dialog lists them. An e2e test does a whole review with the keyboard only: run, step, filter, copy, ask, open the shortcuts dialog.

New tests: `features.test.ts` (ask-more merge, compare rows, citation, session budget and parsing), and `e2e/features.spec.ts` (five scenarios).

## Phase 4: Polish and details (done)

- **Voice:** short, specific, no marketing. Labels are mono caps, sentences are plain. Checked the header, toasts, empty states and errors for the same tone.
- **States in the new style:** `EmptyState` is a left-aligned panel with a mono kicker and registration marks (used by 404, the error page and the Eval empty state). Toasts have a square edge colored by tone. Dialogs and menus use the same ruled frame.
- **Focus:** a 2px ring in the accent color everywhere. Inside tight groups (ledger rows, tabs, count cells, the minimap, palette options) it is drawn inward so a neighbouring panel never cuts it. Text fields get a solid accent edge as well.
- **Sweep:** home, results, viewer, compare, palette, replay, Eval and 404 at 1440, 1024, 768 and 390, light and dark, and the results at 1440 and 390 with reduced motion (numbers are static, nothing animates). Fixed from looking: the header was too crowded at 768 (the Commands button now shows from 1024 up and the Help menu has the same item), a literal `{...}` in the Eval summary text (a template string bug), the 404 panel not filling its width.
- **Bug found and fixed:** after the viewer resized, the PDF tint could be drawn at the old size for a moment, one line off. A page now drops its measured highlight boxes the moment it starts drawing again, so a stale tint is never shown in the wrong place.
- **Known soft spots:** at 1024 the ledger is narrow while the viewer is open, so quotes wrap a lot (it works, it is just tall). The loupe is soft on a non-retina screen.

## Phase 5: Docs (done)

README feature list and five new screenshots (the ledger with the viewer, the palette, compare, the replay with its timeline, and the phone layout). `docs/HOW_IT_WORKS.md` has a new "Design decisions" section (direction, fonts, highlights behind the text, the readout, minimap, margin-note placement, palette, ask-more, compare, session restore, performance, accessibility) and three new interview questions.

---

# Design v2: final summary

## What is done

| Phase | Status |
| --- | --- |
| 0 Three prototypes | Done. You chose B, Instrument. A, C and `roughjs` were removed. |
| 1 Apply the direction | Done: tokens, fonts, wordmark, ledger with readouts, counts as filters, highlights behind the text, margin markers, minimap, stage readout, new first screen with a live quote check, How it works and Eval restyled, lab routes deleted. |
| 2 Signature interactions | Done: minimap, command palette, side notes, loupe, replay timeline. No connector lines, as you asked. |
| 3 Features | Done: ask one more question, compare, copy as citation, session restore, keyboard-first flow. |
| 4 Polish | Done: states, focus rings, microcopy, 1440 / 1024 / 768 / 390 in both themes and reduced motion. |
| 5 Docs | Done. |

Your fixes from the Phase 0 review: highlights are behind the text and never reduce readability (contrast about 11:1 on the strongest tint); markers are in a left gutter beside the page; the state column never wraps.

## What is skipped or partial

- **Minimap ticks are not colored by answer state.** Only verified quotes have a place in the document, so only they get ticks. "Not in document" and thrown-out answers have no position to show.
- **Side notes** are in the wide viewer only (1024px and up) and in the PDF tab. They follow the quotes on screen, not the whole document at once.
- **Loupe:** mouse and pen only (a finger drag scrolls the page), and soft on a non-retina screen.
- **The ledger shows one document at a time** (switch with the documents list). Table, Matrix and Compare show several. Compare shows each document's first verified quote per question.
- **Command palette on a phone:** no keyboard shortcut, and the header button is hidden under 1024px. The Help menu has a Commands item.
- **Session restore is off in demo mode.** PDFs over 12 MB in total are not kept, and the app says so.
- **Results are still keyed by file name.** No real eval has been run, so `/eval` still shows its empty state. Nothing is deployed.
- **At 1024px** the ledger is narrow while the viewer is open, so quotes wrap a lot.

## Rules I kept to

`src/lib/verify.ts` and `eval/cuad.ts` are unchanged (the readout, compare, minimap and notes only read from them). No real Claude calls: every server and test used mock mode with an empty key. No em dashes, no co-author lines, storage wrapped in try/catch, reduced motion supported. All tests are kept and passing.

## New dependencies

None. `roughjs` was added for the margin-notes prototype and removed with it. `lucide-react` and `@playwright/test` were already there. The fonts are now Archivo and Spline Sans Mono through `next/font`. New helper: `scripts/e2e-copy.sh` runs the e2e suite from a throwaway copy of the project, because Next.js allows only one dev server per folder and one was already running.

## Bugs found and fixed while building

- The PDF reloaded on every re-render in my prototype because an inline `onFail` function changed each time.
- A stale highlight tint could show one line off for a moment after the viewer resized. A page now drops its measurements as soon as it redraws.
- A literal `{...}` appeared in the Eval summary text (a template string slip).
- The cancel e2e test was a race with a 200 ms mock delay. The delay is now 1.5 s.
- The ledger `Replay` button was missing after the new view replaced the table header, so it moved into the readout strip.
- Header too crowded at 768px, 404 panel not filling its width, a layout bug where `flex-1` overrode a fixed height.

## What to click through

Run `npm run dev` with `VERBATIM_MOCK=1` in `.env.local`.

1. **First screen:** the statement on the left, the live quote check on the right. Pick the four example quotes, then type your own. "One number changed" is thrown out, "Different capitals" is verified and the readout says `normalized: capitalization`.
2. **Try a contract:** the viewer opens by itself. Read a verified row: the quote, then the readout. Look at a "Not in doc" row (one line) and the thrown-out row (hatched, with a reason and no explanation).
3. **The counts:** press VERIFIED, NOT IN DOC and THROWN OUT, and press again to clear. Turn on reduced motion in your OS and reload: the numbers do not count up.
4. **In the PDF:** the tint is behind the text. The numbered marker is in the left margin. Hover a row and watch the quote tint and the minimap tick light up. Scroll and see the small blue square on rows whose quote is on screen. Drag the minimap window.
5. **Ctrl+K** (Cmd+K on a Mac): type "non comp", Enter. Try "only thrown", "dark theme", "replay".
6. **Side notes** (button above the PDF), **Loupe** (button, or hold Z over the page).
7. **Replay the quote check:** play it, then use the step buttons and drag the timeline.
8. **Ask another:** type a question, press Enter. Only that question runs. Then edit the checklist, and use the button that asks the unanswered questions.
9. **Compare:** drop two PDFs (the same sample twice with different names works), run, open Compare. With two different documents, look for the underlined words.
10. **Cite:** "Copy citation" under a quote, and press `c`. Paste somewhere.
11. **Reload the page:** your session comes back. Then "Clear session".
12. **Keyboard only:** `j` and `k`, `1` `2` `3`, `a`, `c`, `?`.
13. **Light and dark, and a narrow window**, plus `/how-it-works`, `/eval` and a wrong address for the 404 page.

## Decisions for you

- **Run the real eval?** Still the single most useful thing for the recruiter audience (`npm run eval -- --limit 10`, costs money).
- **Show answer states on the minimap?** I could add a second, thin track for "not in document" and thrown-out answers (no position, just a count by page), if you want more on the strip. I left it out because it would be decoration.
- **Key results by file id** if same-named files from different folders matter.
- **A real device check** of the loupe and the phone layout is worth five minutes.

---

## Simplify pass (done)

Rule: simple by default, details on demand. Nothing was removed; each part is hidden until asked for. After a review on a wide screen the default screen has these controls: the three counts (filters), the answer list, the PDF with its highlight, Previous and Next, one "Ask a new question" box with an Ask button, Export, and More (plus the setup rail toggle and the header's theme and Help). An e2e test counts them (10 or fewer, not counting rows and page markers).

- **Behind one More menu:** search, timings and cost, "skip Not in document" while stepping, page map (minimap), zoom controls, magnifier (loupe), side notes, extracted text instead of the PDF, replay the quote check, copy a citation, clear the saved session. The state lives in `useViewOptions`, so the palette and shortcuts reach the same switches (`/` still opens search).
- **One quiet line** replaces the timings strip: `Mock run · 0.4 s · no cost`. The full strip is More, Timings and cost.
- **Compare views** (Ledger, Table, Matrix, Compare) appear only with two or more documents. Row density is no longer on screen (the palette still switches it).
- **Header:** no Commands button and no How it works or Eval links once there are results (Help has them, and Commands with its shortcut). The header cost is plain text, not a button.
- **Labels are sentence case.** Only the verification readout is mono. Section numbers are hidden.
- **The verification readout shows only on the selected answer** (in the ledger row, or in the viewer sheet on a phone). The viewer no longer repeats the quote beside the list, since it is in the list and highlighted on the page.
- **Question flow:** the box is labelled "Ask a new question". Typing in the command palette something that matches no command offers "Ask this as a new question". Checked end to end in mock mode (Enter, the Ask button, and the palette) with `e2e/simple.spec.ts`: the new row appears with an answer state, and the request contains only the new question.
- **Hidden, not deleted:** the viewer's Close button, the per-quote Copy citation button, the PDF and Extracted text tabs, and the density switch are still in the code behind flags or menu items.

---

## Polish pass (done)

1. **Excerpts read as paragraphs.** The landing page's "where it was found" excerpt, and the Extracted text view, collapse PDF line breaks and runs of spaces for display only. `collapseForDisplay` (`src/lib/excerpt.ts`, tested) moves the highlight ranges with the words, so the highlight stays on exactly the same words (an e2e test checks the highlighted text for two quotes). Replay still shows real lines, because the spider walks lines.
2. **"Eval" is now "Accuracy"** in the nav, Help, the palette, the page title and the copy. `/eval` still works.
3. **The checklist reorder hint** shows only on hover or when focus is inside the checklist.
4. **Saved results from a real run.** I ran the real model once on each sample with its matching checklist (`scripts/make-saved-results.ts`, claude-sonnet-5-5, the app's own default settings): contract $0.0118, privacy policy $0.0088, **$0.0206 in total against the $0.25 cap**. Results are in `src/lib/saved-results.json` (each kept quote re-checked against the saved page text by a unit test). "Try a contract" and "Try a privacy policy" now show them instantly, with "Saved from a real Claude run on 28 Nov 2026 · $0.01" and a **Run it live** button that runs the real pipeline (the mock model in mock mode). They are the default in demo mode too. A saved result is used only while the sample's checklist still has the same questions, and the header says "Saved results, nothing run now". Regenerating them costs money, so the script is manual.
5. **Accessibility.**
   - **axe** (`@axe-core/playwright`, a dev dependency, `e2e/a11y.spec.ts`): the landing page and results view in light and dark, and the content pages. Serious and critical issues fail the test. Found and fixed: the count buttons and the ledger rows had labels that did not contain their visible text, and the Help button had no name on narrow screens.
   - **Lighthouse** (production build, mock mode, headless Chromium, 3 runs for the landing page):

     | Page | Performance | Accessibility | Best practices | SEO |
     | --- | --- | --- | --- | --- |
     | Landing, mobile | 99, 100, 100 | 100 | 100 | 100 |
     | Results view, desktop | 96 | 100 | 100 | 100 |

     The results view was measured by restoring a saved session, so Lighthouse loads the real results screen. It first scored 65 because of a layout shift of 0.65: the landing page flashed and then jumped to the results, and the setup panel slid shut after the viewer opened. Fixed by hiding the landing page while a saved session restores (a flag set before first paint, with a 3 s safety timeout) and by starting the setup panel collapsed when the viewer is already open. Shift is now 0.11. Lighthouse's note about source maps is a development hint, not a score item.
- **Also fixed:** running a sample live now clears the old selection so the viewer reopens on the first verified answer of the new run. The e2e helper `tryContractLive` clicks Try a contract and then Run it live, because the mock model is the deterministic one the tests rely on.

---

## Prompt change: whole sentences across line breaks (tried and reverted)

**What I changed.** One rule added to the system prompt in `src/lib/model.ts`: quote the whole sentence or clause that gives the answer, not a fragment, and if it runs across line breaks, keep going to its end and copy it as one passage with the line breaks as they appear. The exact-copy rule, the 6-word minimum and the ban on "..." are unchanged, and nothing in `verify.ts` or `eval/cuad.ts` was touched.

**How it was measured.** Real runs of the 12-question contracts checklist on the first 40 CUAD contracts (the runner's fixed order, `--limit 40`), claude-sonnet-5-5, same settings both times, scored after the quote check. Baseline `eval/summary.json` (before, 2026-11-30) and `eval/summary-prompt-experiment.json` (after, 2026-11-30). Both runs finished all 40 contracts with none failed.

| Measure | Before | After | Change |
| --- | --- | --- | --- |
| Precision | 91.4% | 90.8% | -0.6 pts |
| Recall | 88.7% | 87.3% | -1.5 pts |
| F1 | 90.0% | 89.0% | -1.0 pts |
| Accuracy | 91.7% | 90.8% | -0.8 pts |
| Right clause quoted | 99.4% | 98.9% | -0.6 pts |
| True positives | 181 | 178 | -3 |
| False positives | 17 | 18 | +1 |
| False negatives | 23 | 26 | +3 |
| True negatives | 259 | 258 | -1 |
| Quotes kept | 228 | 220 | -8 |
| Quotes thrown out | 1 | 4 | +3 |
| Answers thrown out (no real quote) | 0 | 3 | +3 |
| Cost per contract | $0.0363 | $0.0376 | |
| Total cost of the run | $1.4505 | $1.5038 | |
| Seconds per contract | 48.9 | 6.7 | |

**What this shows.** The prompt change did not improve the results on these 40 contracts. It made them slightly worse: F1 fell by 1.0 point, and the quote check threw out 3 answers that the model had claimed (the model's own claims before the check were 181 true positives, the same as the baseline, and 178 after the check). Longer, line-spanning quotes are harder to copy character for character, so more of them failed the exact check. Forty contracts is a small sample and the model is not perfectly repeatable, so a difference of a point could partly be noise, but there is no sign of an improvement. I did not tune the prompt further to chase the number. **The change was reverted** (`src/lib/model.ts` is back to the prompt of the baseline run), so the current result is the baseline. The Accuracy page shows the baseline as the current result and this run as "tried and reverted", with both sets of numbers. The files are `eval/summary.json` (current prompt) and `eval/summary-prompt-experiment.json` (the experiment); the baseline used to be called `eval/summary-baseline.json`.

**About the seconds per contract.** The baseline's 48.9 s average is inflated by network stalls during that run (one contract took 560 s and another 128 s). Treat the two latency figures as not comparable.

**Total eval cost.** $4.2314 across three real runs, all with `--max-cost 7`:

| Run | Cost | Note |
| --- | --- | --- |
| Baseline, first attempt | $1.2771 | 33 of 40 contracts finished. 7 failed with "Connection error", so I discarded it and ran again |
| Baseline, complete | $1.4505 | 40 of 40 |
| After the prompt change | $1.5038 | 40 of 40 |
| **Total** | **$4.2314** | **Eval budget left: $10.7686 of $15** |

---

## Haiku 5.5 against Sonnet 5.5 (measured)

**What I did.** The same 40 contracts, the same 12-question checklist, the same (reverted, current) prompt and the same settings, with `--model claude-haiku-5-5 --max-cost 3`. Sonnet is the current-prompt baseline run above. Both finished all 40 contracts with none failed.

**The price.** I looked it up in the Anthropic docs (https://platform.claude.com/docs/en/models/haiku-5-5/overview) before the run and added it to `src/lib/pricing.ts`: $0.10 per million input tokens and $0.50 per million output tokens for prompts up to 100,000 tokens, and $0.50 and $2.50 above that. This is the only model with a size tier, so `costUsd` now supports one (the higher rate applies to the whole request when the prompt is over the line, which is the cautious reading). No contract in this run was near the line. Unit tests cover the tier (`tests/pricing.test.ts`).

| Measure | Sonnet 5.5 | Haiku 5.5 | Change |
| --- | --- | --- | --- |
| Precision, after the quote check | 91.4% | 79.1% | -12.4 pts |
| Recall, after the quote check | 88.7% | 90.7% | +2.0 pts |
| F1, after the quote check | 90.0% | 84.5% | -5.6 pts |
| Precision, model's raw claims | 91.4% | 78.8% | -12.6 pts |
| Recall, model's raw claims | 88.7% | 91.2% | +2.5 pts |
| F1, model's raw claims | 90.0% | 84.5% | -5.5 pts |
| Answers thrown out | 0 | 2 | +2 |
| Quotes dropped | 1 | 3 | +2 |
| Quotes kept | 228 | 271 | +43 |
| Cost per contract | $0.0363 | $0.0025 | |
| Total cost of the run | $1.4505 | $0.1010 | |
| Seconds per contract | 48.9 | 9.8 | |

"Answers thrown out" and "quotes dropped" are what the quote check does, so they exist only after the check. The raw-claims rows are the model's answers before the check.

**What this shows.**
- Haiku is about 14 times cheaper per contract ($0.0025 against $0.0363), but its precision is 12 points lower: it says a clause is present when the lawyers did not label one (49 false positives against 17 after the check). Its recall is a little higher (90.7% against 88.7%). Net F1 is 5.6 points lower.
- The quote check helped Haiku a little: 2 answers it claimed were thrown out because no quote was real, so the claimed false positives fell from 50 to 49. The check cannot fix the main weakness, because most of Haiku's false positives come with a real quote from the contract that simply does not answer the question. That is the case the check is not built to catch.
- Sonnet's seconds per contract is inflated by network stalls during that run (one contract took 560 s), so do not read the speed difference as real. Haiku is faster, but this run does not measure by how much.
- Forty contracts is a small sample. Treat the gap in precision as real in direction and rough in size.
- I did not change the production model. The app still defaults to Sonnet 5.5 (`REVIEW_MODEL`).

**Total eval cost so far: $4.3324** across four real runs (the three Sonnet runs above at $4.2314, and Haiku at $0.1010). Eval budget left: $10.6676 of $15.

