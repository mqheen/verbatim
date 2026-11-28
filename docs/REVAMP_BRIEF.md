# Verbatim revamp brief

You are doing a full design revamp of Verbatim and adding features that make it more useful and easier to understand. This is a long task. Work through the phases in order, commit after each one, and keep going until every phase is done or you hit a real blocker. Read this whole file before starting, and come back to it whenever you finish a phase.

## Context

Verbatim reviews PDFs against a checklist. Claude answers each checklist question with exact quotes, and the code checks that every quote really appears in the document. An answer is one of three things:

- **Found**: at least one quote was located in the document (with its page).
- **Not in document**: the model said the document doesn't answer it.
- **Thrown out**: the model claimed an answer, but none of its quotes exist in the document.

The audience is (1) recruiters and engineers looking at this as a portfolio project for AI engineering internships, who will spend about 60 seconds on it, and (2) real users checking contracts, privacy policies, leases, and research papers. The revamp should make the core idea, "every answer is backed by a quote we checked," obvious within seconds, and make the app pleasant to use.

Read `CLAUDE.md`, `README.md`, `docs/HOW_IT_WORKS.md`, and the code in `src/`, `eval/`, and `tests/` before you change anything.

## Non-negotiable rules

1. **Protected logic.** Do not weaken anything listed as protected in `CLAUDE.md` (quote verification in `src/lib/verify.ts`, scoring in `eval/cuad.ts`). New features may *use* them. If you believe one needs to change, stop and ask.
2. **No verified quote, no answer.** No UI may present a thrown-out answer, or its explanation, as fact.
3. **Honest visuals.** Animations must reflect what actually happens. Never show fake progress, fake percentages, or a "found" animation for something that wasn't verified. Label animations truthfully, for example "Replaying the quote check."
4. **No invented numbers anywhere.** No "99% accurate" copy, no placeholder metrics that look real. The eval page shows real results from a file, or an empty state.
5. **Don't spend API money.** Do all development and testing in mock mode (`VERBATIM_MOCK=1`). Never run the real eval or real Claude calls without asking me first.
6. **Tests stay green.** Run `npm test`, `npm run lint`, and `npm run typecheck` before every commit. Never delete or skip a test to make it pass. Add tests for every new piece of pure logic.
7. **Writing style.** No em dashes in any user-facing text. Plain, friendly, short copy. Nothing that sounds like marketing.
8. **Commits.** Commit after each phase with a clear message. No co-author lines.
9. **Dependencies.** Keep them few and justified. Fine: an icon library (for example `lucide-react`), a small animation library if it really helps, `@playwright/test` as a dev dependency for screenshots and smoke tests. Avoid large UI kits. Don't add a database or auth.
10. **Accessibility and themes.** Everything works with keyboard only, has visible focus states and labels, meets contrast in light and dark mode, and respects `prefers-reduced-motion` (every animation has a reduced or static version).
11. **Browser storage.** Wrap every `localStorage` read and write in try/catch. The app must work when storage is blocked.
12. **This machine has 8 GB of RAM.** Run one dev server at a time and stop it when you're done with it.

## How to work

- **Plan first.** Before Phase 1, write `docs/REVAMP_LOG.md` with your plan for each phase, the files you expect to touch, and any risks. Keep it updated: after each phase, add what you did, what you skipped and why, and anything I should check.
- **Look at your own work.** Use Playwright in mock mode to take screenshots of key screens at 1440px and 390px wide, in light and dark mode, and actually look at them before you call a phase done. Save them to `docs/screenshots/` (it's fine to commit a few final ones for the README).
- **Small steps.** Prefer several small components over one huge file. `ReviewApp.tsx` should end up as a thin shell.
- **Decide sensibly.** If something is ambiguous, choose the option that best serves "obvious within seconds" and note the choice in the log. Only stop to ask for the protected-logic or money rules above.

## Design direction

Give Verbatim a real identity instead of a default Tailwind look. Use a frontend design skill if you have one.

- **Concept:** an editorial, document-review feel. Think a careful reader's desk: warm off-white "paper" surfaces in light mode, deep ink in dark mode, generous whitespace, strong typographic hierarchy.
- **Type:** a distinctive serif for headings and the wordmark (for example Fraunces, Newsreader, or Instrument Serif via `next/font/google`), and a clean sans for UI text. Tabular numbers for costs and counts.
- **Motif:** the quotation mark. Use a large, stylized quote mark in the wordmark, empty states, and the verified badge.
- **Color:** define tokens in CSS variables, with no hard-coded colors in components. One accent for "verified" (a confident green or teal), amber for "thrown out", and a quiet neutral for "not in document". Highlights in the PDF use the same verified color at low opacity.
- **Motion:** purposeful and quick (150 to 300 ms). It should guide the eye to where the answer is, never decorate for its own sake.
- **Consistency:** one set of components (button, badge, card, tabs, tooltip, dialog, toast) used everywhere.

## Phases

### Phase 1: Foundations

- Design tokens (color, type scale, spacing, radius, shadow) for light and dark, plus a manual theme toggle that remembers the choice.
- Fonts, a wordmark (serif "Verbatim" with the quote-mark motif), and a favicon to match.
- Base components: Button (primary, secondary, ghost), Badge, Card, Tabs, Tooltip, Dialog, Toast, Skeleton, EmptyState, Kbd.
- Split `ReviewApp.tsx` into components (ChecklistPanel, UploadPanel, ResultsTable, DetailPanel, and so on) with no behavior change. Existing tests must still pass.

**Done when:** the app looks consistent in both themes, nothing behaves differently yet, and tests pass.

### Phase 2: First impression and onboarding

- A compact hero at the top: the wordmark, one sentence on what it does, and three steps with icons: **Upload → Ask → Get verified quotes**.
- Prominent **"Try a contract"** and **"Try a privacy policy"** buttons (these already exist, so restyle them). A visitor should see real results in two clicks.
- A short "How the quote check works" explainer: a small diagram or illustration showing a model answer, the quote being searched for in the document, and it being kept or thrown out. Link to a fuller page (Phase 9).
- First-time hints: after the first results appear, a callout with an arrow pointing at the first verified cell saying "Click any answer to see it highlighted in the PDF." Dismiss it after the first click or on close, and remember that. Add a "Show tips again" option in a help menu.
- A keyboard shortcuts dialog opened with `?`.

**Done when:** someone who has never seen the app understands what to do without reading the README.

### Phase 3: Workspace layout

- A three-zone workspace once results exist: checklist and documents (collapsible) on the left, the results table in the middle, and the document viewer on the right. Clicking a cell opens the viewer beside the table. Nothing should open far below the fold.
- On narrow screens: stacked layout, with the viewer as a full-screen sheet and a clear back button.
- A sticky header with the wordmark, run status, cost so far, theme toggle, and help.
- A scroll hint (a fade with an arrow) when table columns overflow, plus sticky document names and wrapped question headers.

**Done when:** at 1440px you can click through every answer without scrolling the page, and at 390px it's still usable.

### Phase 4: Results table and answer cells

- Cells clearly look clickable: pointer cursor, hover lift, a "View in PDF →" label on hover or focus, and a visible selected state.
- A verified cell shows a short quote preview, a "Verified · p. N" badge with a check icon, and the one-line explanation. A "Not in document" cell shows the explanation in a muted style. A "Thrown out" cell shows a clear warning style with "Quote not found in document" and no explanation.
- Per-document summary chips in the row header, like "7 found · 5 not in document · 0 thrown out".
- Filters: All / Found / Not in document / Thrown out, plus a search box that filters by text inside quotes and explanations.
- A compact "matrix" view toggle: a grid of colored squares (documents × questions) for comparing many documents at a glance, with a tooltip per square.
- Keyboard navigation: arrow keys move between cells, and Enter opens the viewer.

**Done when:** the three states are distinguishable at a glance, in color and in shape or icon, so it doesn't rely on color alone.

### Phase 5: Document viewer

- Builds on the existing pdf.js rendering and quote positioning. Don't change how quotes are located unless it's needed for these features, and keep the existing tests passing.
- Page thumbnails rail, zoom in and out, and fit to width.
- **All verified highlights for the document** shown on the page, each tagged with a small numbered marker matching its question. The selected question's highlight is stronger.
- **Two-way linking:** clicking a highlight in the PDF selects its cell in the table.
- Auto-scroll to the selected quote with a single pulse.
- **← Previous / Next →** buttons and arrow keys to step through answers, with an option to skip "Not in document".
- Thrown-out quotes listed under the viewer, crossed out, with "Searched the whole document. This text isn't in it."
- The "Extracted text" tab stays as a fallback.

**Done when:** you can review a whole document from the viewer alone.

### Phase 6: Verification replay (the crawler)

This turns the quote check into something you can watch. It has to be honest.

- **While Claude is working,** show an animated "reading" state for that document (for example a scan line moving down page thumbnails), clearly labeled "Claude is reading the document." Don't show a fake percentage. Do show real stages: "Extracting text → Waiting for Claude → Checking quotes → Done", advancing only when each stage really completes.
- **After results arrive,** offer **"Replay the quote check."** A small crawler (a cute spider that walks along the text lines works well, or another character if you have a better idea) moves through the document page by page. For each quote the model gave, it travels to where the code actually found it and "spins" the highlight there with a checkmark. For a thrown-out quote, it searches the pages, shows the quote text with a red cross, and says "Not in document." It runs from the real verification results, not a script.
- It's skippable, can play at 1x or 2x speed, has a static summary under reduced motion, and never runs automatically more than once per session unless asked.
- Put the replay's sequencing logic (the order of steps built from a DocumentReview) in a pure function with tests.

**Done when:** watching the replay teaches someone how the quote check works, and every step matches the real result.

### Phase 7: Checklists

- A template gallery as cards (Contracts, Privacy policies, ML research papers, Leases) showing question counts.
- Checklist editor: drag to reorder, edit inline, delete with undo (toast), optional per-question guidance field, and a 25-question limit with a friendly message.
- Save custom checklists in localStorage. Import and export them as JSON, with the JSON validated before use.
- Share a checklist with a link (encode it in the URL hash, and validate it on load).
- Warn before running if the chosen checklist obviously doesn't match the document type. Keep this a hint, not a block.

**Done when:** a user can build, save, reuse, and share their own checklist without touching code.

### Phase 8: Running and exporting

- Drag-and-drop upload over the whole upload area, with file type and size checks and friendly errors. Show the page count before running if it's cheap to get.
- Run up to 2 documents at a time. Per-document status, a cancel button, and retry for failed documents. A failed document never blocks the others.
- A running cost and token total, plus a per-document breakdown in a popover.
- Exports: CSV (already exists, so restyle the button), JSON (full results), and a clean printable report (a print stylesheet or a dedicated report view) listing each question with its verified quotes and page numbers, a "Not legal advice" note, and the date.
- Toasts for success and error. Never fail silently.

**Done when:** a 5-document batch runs smoothly in mock mode with one simulated failure, and all three exports work.

### Phase 9: Showcase pages

- `/how-it-works`: a polished page explaining the pipeline (PDF to text, structured output, quote check, three answer states) with a diagram and a short FAQ. Written for a recruiter. No invented numbers.
- `/eval`: reads a committed summary file (create `eval/summary.json` support: have `eval/run-cuad.ts` also write a small summary file that can be committed, separate from the gitignored full results). If no summary exists, show a friendly empty state explaining how to run the eval. If one exists, show precision, recall, and F1 after the quote check vs the model's raw claims, as a simple chart, plus contracts evaluated, cost per contract, quotes thrown out, and the date and model. Follow good chart practice: labeled axes, no 3D, accessible colors.
- Link both pages from the header.

**Done when:** both pages look finished. `/eval` shows the empty state (there are no real results yet, so don't invent any).

### Phase 10: Safe public demo mode

Needed before this can be deployed with my API key.

- A `VERBATIM_DEMO=1` mode: only the sample documents can be reviewed (uploads disabled with a friendly note), plus a simple per-IP rate limit and a daily request cap on the server (in-memory is fine, with comments on its limits on serverless).
- A clear banner in demo mode.
- Tests for the rate limit and cap logic.
- Document the env vars in `.env.example` and the README.

**Done when:** with demo mode on, nothing except the samples can reach the Claude API.

### Phase 11: Quality pass

- Loading skeletons, empty states, and error states for every screen.
- Check the whole app at 1440, 1024, 768, and 390 px, in light and dark mode, and with reduced motion. Fix what's off.
- Keyboard-only run-through of the main flow. Fix focus traps and missing labels.
- A Playwright smoke test in mock mode: load the page, click "Try a contract", run the review, open a cell, see the highlight, step with Next, export CSV. Add it as `npm run test:e2e` (separate from `npm test`).
- Make sure `npm run build` succeeds.

### Phase 12: Docs

- Update `README.md`: a short pitch, 2 or 3 screenshots, how to run, how demo mode works, and a link to `/how-it-works`.
- Update `docs/HOW_IT_WORKS.md` with the new architecture (components, replay sequencing, demo mode) and new interview questions.
- Finish `docs/REVAMP_LOG.md` with a summary of everything you did and a checklist of things I should look at in the browser.

## Optional, only if everything above is done

- Small prompt change in `src/lib/model.ts` so quotes cover the whole sentence or clause, even across line breaks. This is not protected logic, but note that it changes eval results, so mention it in the log.
- Compare two documents side by side for the same checklist.
- A "copy as citation" button on each quote (for example `Lease.pdf, p. 3: "..."`).

## When you finish

Give me:
1. a summary of each phase (done, partly done, or skipped, with the reason),
2. the list of new dependencies and why each was needed,
3. exactly what I should click through in the browser to check everything,
4. anything you think I should decide next.
