# Verbatim 1.0 brief: from demo to a real product

Verbatim works and looks good, but right now it's a single-session tool with no accounts. This brief turns it into a product real people can sign up for, use on their own documents, and come back to. It's a long task. Work phase by phase, commit after each one, and keep going unless a rule below says to stop.

Read this whole file, then `CLAUDE.md`, `AGENTS.md`, `docs/REVAMP_LOG.md`, `docs/HOW_IT_WORKS.md`, and the current code before changing anything. This project uses a recent Next.js version, so check the current Next.js and Supabase docs instead of relying on memory for APIs like auth helpers, middleware or proxy files, and key names.

## Goals

1. Anyone can still try the saved sample results with no account. Recruiters must never hit a login wall.
2. Signing in with Google lets a user upload their own PDFs, run reviews, and find them again later on any device.
3. The owner's API spending is strictly limited, with limits counted exactly in the database.
4. People's documents are private, protected by row-level security, and truly deleted when they ask.
5. Everything is explainable in an interview: clear schema, clear policies, clear limits.

## Rules

Every rule from `docs/REVAMP_BRIEF.md` and `docs/DESIGN_V2_BRIEF.md` still applies: protected logic in `verify.ts` and `eval/cuad.ts`, no verified quote means no answer, honest visuals, no invented numbers, mock mode for development, tests stay green and are never deleted to pass, no em dashes in user-facing text, no co-author lines, accessibility, reduced motion, and one dev server at a time on this 8 GB Mac. The simplify-pass rule also stays: the default screen keeps at most about 10 controls, enforced by the existing e2e test.

New rules:

1. **Secrets.** The Supabase secret (service role) key and the Anthropic key are server-only. Never import them into client code. Add a check (a test or a build step) that fails if either appears in the client bundle.
2. **RLS on every table and on storage.** Default deny. Users can only read and write their own rows and files. Anything that must cross users (share links, quotas, admin stats) goes through server code or a `security definer` function with a narrow, reviewed purpose.
3. **Privacy.** Never log document text, quotes, or file names to server logs or analytics. Log IDs, counts, timings, and errors only.
4. **Real deletion.** Deleting a review, a document, or an account removes the database rows and the stored files, not just a flag.
5. **No auth bypass in production.** If you need a test-only login for e2e, it must be impossible to enable on Vercel or in a production build, and a test must prove that.
6. **Money.** Real Claude calls only with my permission. Development and e2e use the mock model.
7. **Planned stops.** Stop and wait for me only where a phase says so (manual setup I have to do in a browser), or for the protected-logic and money rules.

## Phase 0: Plan and setup guide (stop after this phase)

- Write the plan in a new `docs/V1_LOG.md`: schema, policies, routes, and risks.
- Write `docs/SETUP_SUPABASE.md`, a step-by-step guide I can follow in a browser. Use exact menu names where you can, and say "check the current dashboard" where you can't be sure. Cover:
  - creating a Supabase project (free tier) and finding the project URL and keys,
  - enabling Google sign-in in Supabase,
  - creating the OAuth client in Google Cloud Console (consent screen, scopes limited to email and profile, authorized redirect URIs for localhost and the Vercel domain),
  - where each value goes in `.env.local` and in Vercel,
  - publishing the consent screen so people other than me can sign in, and what Google may require for that.
- Update `.env.example` with every new variable, marked public or server-only.
- **Stop and tell me what to do.** Continue after I confirm the project and Google sign-in are set up.

## Phase 1: Database and storage

Create SQL migrations in `supabase/migrations/`, applied in order, with a script to run them.

Suggested tables (adjust if you have a good reason, and log it):

- `profiles`: one per user, with display name, created date, and an `is_admin` flag that only the database owner can set.
- `checklists`: a user's saved checklists (name, items as JSON, updated date).
- `reviews`: one review session (title, checklist snapshot, created date, status).
- `documents`: one per uploaded PDF in a review (file name, storage path, page count, size, extracted page text, status, error).
- `answers`: verified results per document and question (status, quotes with pages, dropped quotes, explanation, readout data).
- `usage`: one row per model call (user, document, tokens, cost, latency, day), used for quotas and stats.
- `share_links`: random token, review id, created date, optional expiry, revoked flag.

Requirements:

- RLS enabled on every table, with policies for select, insert, update, and delete written explicitly per table.
- A private storage bucket for PDFs, with paths like `{user_id}/{review_id}/{document_id}.pdf` and storage policies that only let the owner read or write their folder.
- Indexes for the queries the app actually runs.
- A short RLS test script that creates two throwaway users, checks that user B can't read, change, or delete anything of user A's (rows and files), then cleans up. Document how to run it.

## Phase 2: Sign-in

- Google sign-in through Supabase Auth, using the current recommended setup for this Next.js version, with sessions that work in server components and route handlers.
- Signed out: the landing page, the live quote check, and saved sample results all work exactly as now. Uploading shows "Sign in with Google to review your own documents."
- Signed in: a small account menu (name, History, Usage, Sign out), still within the control budget.
- On first sign-in, offer to import checklists the user saved in this browser before signing in.
- Handle errors clearly (cancelled sign-in, expired session).

## Phase 3: Saved reviews and history

- When a signed-in user runs a review, save the review, documents, and answers as they complete.
- A History page lists past reviews (title, date, document count, counts of verified, not in document, thrown out). Open, rename, and delete them.
- Opening a saved review restores the whole workspace, including the PDF viewer with highlights (the PDF loads through a short-lived signed URL).
- "Ask a new question" on a saved review saves the new column.
- Session restore from browser storage stays for signed-out sample use only.

## Phase 4: Limits that protect the owner's money

- Per-user limits: documents per day, pages per document, and file size, set with environment variables. Suggested defaults are 10 documents per day, 60 pages, and 20 MB.
- A global daily cap on model calls across all users, also an environment variable.
- Enforced on the server before calling the model, with an atomic database check (no race where two requests both slip under the limit). Put the decision logic in a pure function with tests, and the atomic part in SQL.
- The app shows clear messages: what limit was hit, when it resets, and the user's remaining allowance on a small Usage page.
- Demo-mode limits for signed-out visitors keep working.

## Phase 5: Files and retention

- Uploads go to the private bucket. Extracted text is stored so reopening doesn't need re-extraction.
- Retention: PDFs and their rows are deleted automatically after a set number of days (environment variable, suggested 30). Use a scheduled job (a Vercel cron route protected by a secret, or a database scheduled job if available on the free tier). Tell users the retention period where they upload.
- Scanned PDFs with no text layer get a clear message explaining why they can't be reviewed yet.

## Phase 6: Checklists and sharing

- Saved checklists sync to the account, alongside the existing import, export, and share-by-link features.
- Share a review: the owner creates a read-only link that shows the questions, answers, and verified quotes with page numbers. Including the PDF itself is a separate opt-in. Owners can revoke links. Shared pages show who shared it only if the owner opts in.
- Shared pages are rendered on the server with narrowly scoped access. A test checks that a revoked or wrong token shows nothing.

## Phase 7: Privacy and account controls

- A plain-language Privacy page: what's stored, for how long, that documents are sent to the Claude API to be reviewed, that nothing is used for advertising, and how to delete everything. No legal boilerplate pretending to be more than it is.
- Account settings: download all my data (JSON plus PDFs as a zip or links), and "Delete my account and all data," with confirmation, which removes rows, files, share links, and the auth user.
- A short "Not legal advice" note stays wherever answers are shown.

## Phase 8: Owner dashboard

- An admin-only page (gated by `is_admin`, checked on the server) showing real totals: users, reviews, documents, model calls, total cost, cost per document, and a simple chart over time. Aggregates only, never document content.
- These are the only numbers I'd ever quote publicly about usage, so they must come straight from the database.

## Phase 9: Hardening

- Validate every input on the server with zod. Check every route for authentication and ownership.
- Rate-limit uploads and model calls per user and per IP.
- Make sure no secret is in the client bundle, error pages don't leak internals, and logs follow the privacy rule.
- Run a security review of policies and routes and write the findings and fixes in `docs/V1_LOG.md`.

## Phase 10: Tests

- Unit tests for limits, retention, share tokens, data export, and any new pure logic.
- The RLS test script from Phase 1 passes.
- E2E in mock mode: signed-out sample flow, sign-in (using a test-only method that can't run in production), upload and review, reopen from History, ask a new question on a saved review, share and revoke, delete account.
- Lint, typecheck, unit tests, e2e, and `npm run build` all pass.

## Phase 11: Deploy and docs

- `docs/DEPLOY.md`: Vercel environment variables (public vs server-only), Google redirect URIs for the production domain, cron setup, and a pre-launch checklist (RLS test passes, secrets check passes, limits set, spending cap set in the Anthropic console, auth bypass impossible).
- Update `README.md` and `docs/HOW_IT_WORKS.md` with the architecture: schema diagram, auth flow, RLS approach, limits, retention, and new interview questions.
- Finish `docs/V1_LOG.md` with a summary: what's done, what's skipped, new dependencies and why, and a click-through checklist for me.

## When you finish

Give me each phase's status, new dependencies and why, the security review findings, exactly what to click through, and any decisions for me.
