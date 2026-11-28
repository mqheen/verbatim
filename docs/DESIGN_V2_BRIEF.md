# Verbatim design v2 brief

The revamp in `docs/REVAMP_BRIEF.md` is done, and the layout and features work well. The problem now is the look: it reads as a generic AI-made app. This brief replaces the visual design with something distinctive and adds ambitious interactive features. It's a long task. Work through it phase by phase, commit after each phase, and keep going unless a rule below says to stop.

Read this whole file, then `CLAUDE.md`, `docs/REVAMP_LOG.md`, and the current code before changing anything.

## Rules carried over

Every non-negotiable rule from `docs/REVAMP_BRIEF.md` still applies: protected logic in `verify.ts` and `eval/cuad.ts`, no verified quote means no answer, honest visuals, no invented numbers, mock mode only (never spend API money without asking), tests stay green and are never deleted to pass, no em dashes in user-facing text, no co-author lines, accessibility and reduced motion, try/catch around browser storage, and one dev server at a time on this 8 GB Mac.

Additional rules for this brief:

1. **Keep everything that works.** Features, tests, routes, demo mode, and the e2e suite stay. This is a redesign plus new features, not a rewrite of the logic.
2. **Interactions must earn their place.** Every interactive effect has to help someone find, trust, or compare an answer. If it's only decoration, cut it.
3. **Performance.** Animations run at 60 fps on a mid-range laptop. Use transforms and opacity, requestAnimationFrame, and avoid layout thrashing. Large effects are disabled under reduced motion.
4. **New dependencies are allowed** if they're small and justified in the log (for example a gesture or spring library, or rough.js for hand-drawn strokes). No UI kits.

## What "looks AI-generated" means here (avoid all of these)

- Fonts: Inter, Geist, Fraunces, Newsreader, Instrument Serif, Playfair, Space Grotesk, or any "elegant serif headline over warm cream paper" combination.
- Purple or blue gradients, glassmorphism, glowing blobs, sparkle or wand icons for AI, emoji as icons.
- Everything in identical rounded cards with soft shadows and generous padding.
- Centered hero with a headline, subhead, and two pill buttons.
- Generic copy like "Unlock insights" or "Supercharge your workflow."

Aim instead for an interface that looks like it was designed by one person with a clear point of view: specific typography, a deliberate grid, sharp choices, and details that reward a closer look.

## Phase 0: Three directions, then I pick (stop after this phase)

Build three real style prototypes at `/lab/a`, `/lab/b`, and `/lab/c`. Each one renders the actual sample results in mock mode, with the results table, the document viewer with highlights, and one signature interaction working, so I can judge the feel rather than a mood board. Take screenshots at 1440 and 390, light and dark if the direction has both, and put them in `docs/screenshots/lab/`.

Use these three directions as the starting point. Push each one hard so they're clearly different:

**A. Evidence board.** A forensic, case-file feel. Near-black and bone white with one signal color (safety orange or highlighter yellow). A grotesk plus a monospace for data. Documents are treated as exhibits. Signature interaction: **live connector lines**, thin strings drawn from a selected answer cell to its highlighted quote in the PDF, that follow scrolling and resizing. A "VERIFIED" stamp lands on a cell when its quote is confirmed.

**B. Instrument.** Swiss and technical, like lab equipment or a precise measurement tool. A strict visible grid, hairline rules, big tabular numbers, monospace labels, and one sharp accent. Signature interactions: a **document minimap** (a tall strip showing every page with highlight density, click or drag to jump), a **command palette** (Cmd+K) that can do everything in the app, and a scanner light bar during processing that reflects the real stages.

**C. Margin notes.** The document is the center of the page, and answers live in the margin beside the exact lines they come from, like a reviewer's annotations. Real highlighter strokes (hand-drawn style, for example with rough.js), handwritten-style arrows from each note to its passage, and a clean sans for everything else. Signature interaction: **margin mode**, where each verified answer is a note pinned next to its quote. Hovering a note draws its arrow, and notes avoid overlapping each other. The table still exists as the "grid view."

Font choices are yours, as long as they avoid the list above, fit the direction, and are free to use. Say why you picked them.

Then **stop and ask me to choose** a direction, or a mix (for example "B, with C's margin mode"). Summarize each in 3 lines with the screenshot paths. This is the one planned stop in this brief.

## Phase 1: Apply the chosen direction everywhere

- Replace the design tokens, fonts, wordmark, favicon, and every component's styling to match the chosen direction.
- Redesign the first screen so it doesn't use the centered-hero pattern. It should explain the product through the product itself, for example a live mini demo running on the sample contract.
- Restyle `/how-it-works` and `/eval` to match.
- Delete the `/lab` routes once the direction is applied, but keep their screenshots.
- Retake all README screenshots.

**Done when:** no screen still looks like the old design, and the app passes the "avoid" list above.

## Phase 2: Signature interactions, built properly

Build the signature interaction(s) of the chosen direction to production quality, plus whichever of these fit the direction (at least three):

- **Connector lines** between a selected cell and its highlight, recalculated on scroll and resize, hidden when either end is off screen, with a static fallback.
- **Margin mode** as an alternative to the table, with collision-free note placement (put the placement algorithm in a pure function with tests).
- **Document minimap** with highlight density per page, drag to scrub.
- **Command palette** (Cmd+K or Ctrl+K): jump to any answer, switch checklist, filter, export, toggle views, run replay, open help. Fuzzy search, keyboard only, accessible.
- **Loupe** on the PDF: hold a key or toggle to magnify under the cursor.
- **Replay timeline:** the existing spider replay gets a scrubbable timeline with step markers, pause, and step forward and back.

**Done when:** each one works with mouse, keyboard, and touch where relevant, has a reduced-motion version, and has tests for its pure logic.

## Phase 3: Features that make it more useful

1. **Ask one more question.** After a run, the user can add a question and run only that new column across all documents, instead of rerunning everything. Results merge into the existing table. (In mock mode this uses the mock model. The real model call path must stay the same as today.)
2. **Compare mode.** Pick two to four documents and see the same questions side by side, with the verified quotes aligned. Differences are emphasized, for example "60 days" vs "90 days" in the same row. Keep the difference detection simple and honest: show both quotes, and only flag a difference when the extracted text differs, never claim one is better.
3. **Copy as citation** on every verified quote, for example `Services Agreement.pdf, p. 2: "..."`.
4. **Session restore.** Keep the last run's results and checklist in IndexedDB or localStorage (wrapped in try/catch), with a clear "Clear session" button. PDFs can be kept only if they fit comfortably. Otherwise say the PDF needs to be re-added to view pages.
5. **Keyboard-first flow.** A user can do an entire review without a mouse, and the shortcuts dialog lists everything.

**Done when:** all five work in mock mode, have tests for their logic, and are in the e2e suite.

## Phase 4: Polish and details

- Microcopy in a consistent, human voice. Short, specific, no marketing.
- Considered empty, loading, error, and success states in the new style.
- Focus states that look designed, not default.
- Check 1440, 1024, 768, and 390, light and dark if applicable, and reduced motion. Fix what's off.
- Make sure `npm run build`, `npm test`, `npm run test:e2e`, lint, and typecheck all pass.

## Phase 5: Docs

- Update README screenshots and the feature list.
- Add a "Design decisions" section to `docs/HOW_IT_WORKS.md`: the chosen direction, the fonts and why, how connector lines or margin placement work, and how performance and accessibility were handled. Write it so I can explain it in an interview.
- Add a design v2 section to `docs/REVAMP_LOG.md` with per-phase entries, then a final summary: what's done, what's skipped, new dependencies, and a click-through checklist for me.

## When you finish

Give me the same kind of summary as last time: each phase's status, new dependencies and why, bugs you found and fixed, exactly what to click through, and any decisions for me.
