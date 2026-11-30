# Verbatim 1.0 log

Working notes for `docs/V1_BRIEF.md`. The plan comes first. After it, one entry per phase.

## Ground rules I am working under

- `src/lib/verify.ts` and `eval/cuad.ts` are protected. Nothing here edits them.
- No real Claude calls without permission. Development and e2e use the mock model (`VERBATIM_MOCK=1`, empty `ANTHROPIC_API_KEY`).
- The Supabase secret key and the Anthropic key are server-only. A test will fail the build if either appears in the client bundle (Phase 9).
- Never log document text, quotes or file names. Logs carry IDs, counts, timings and errors only.
- Default deny: RLS on every table and on storage. Anything that crosses users goes through server code or a narrow `security definer` function.
- The default screen keeps at most about 10 controls (the existing e2e test). The account menu has to fit inside that budget.
- Recruiters never meet a login wall: the live quote check and the saved sample results work with no account, exactly as now.

## Facts checked against the current docs

- This Next.js (16) renamed middleware to **`proxy.ts`** (`export function proxy`, same folder level as `app`, or in `src`). It is where Supabase's session refresh goes. Source: `node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md`.
- With `cacheComponents` on, anything that reads the session cookie runs at request time, so it cannot be in the static shell. Authenticated UI streams in behind `<Suspense>`. Source: `.../02-guides/authentication-with-cache-components.md`. The landing page stays static; only the account menu and signed-in pages are dynamic.
- Supabase's current server-side auth package is **`@supabase/ssr`** with `@supabase/supabase-js`. The proxy refreshes the session by calling **`supabase.auth.getClaims()`** (it validates the JWT signature; `getSession()` is not trusted on the server). Source: supabase.com/docs/guides/auth/server-side/creating-a-client.
- Key names are now **`NEXT_PUBLIC_SUPABASE_URL`** and **`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`** (`sb_publishable_...`) for the browser, and a **secret key** (`sb_secret_...`) for servers. The older `anon` and `service_role` keys still work until the end of 2026 but are not used here. Source: supabase.com/docs/guides/getting-started/migrating-to-new-api-keys.
- For Google sign-in, the redirect URI registered in Google Cloud is Supabase's callback, `https://<project-ref>.supabase.co/auth/v1/callback`. The app's own return route (`/auth/callback`) goes in Supabase's redirect allow list, not in Google. Source: supabase.com/docs/guides/auth/social-sign-in/auth-google.

## Project settings that shape the migrations

The Supabase project has **"Enable RLS on new tables automatically" ON** and **"Grant API access to new tables automatically" OFF**. Both are the safer settings, and they change how the SQL must be written:

- RLS starts enabled on every new table, but each migration still says `alter table ... enable row level security` itself, so the files are correct on any project (it is harmless to repeat).
- With automatic grants off, **no API role can touch a new table until a migration grants it**. That applies to `authenticated` and `anon` (the browser and signed-in server code) and also to `service_role` (the secret key: server code that runs the quota function, retention and sharing). So every table, and every function, gets explicit `grant` statements, written next to its policies.
- Grants are the first gate and policies are the second. A user needs both: a table privilege and a policy that lets the row through. The grants are as narrow as the policies: `authenticated` gets only the operations that have a policy (for example `select` only on `usage`, and `update (display_name)` only on `profiles`), `anon` gets nothing on tables, and `service_role` gets what server code needs.
- Functions: each `security definer` function gets `revoke all on function ... from public, anon, authenticated` and then a `grant execute` to exactly the roles that may call it (`shared_review` to `anon`, `authenticated` and `service_role`; the quota function to `service_role` only).
- Storage policies on `storage.objects` are unaffected by this setting, but the migration checks the bucket exists and its policies are in place.
- The two-user RLS test also checks the grants: with an unprivileged role, a table with no grant must fail with a permission error, not just return no rows.

## Plan

### Schema

All tables are in `public`, all have RLS enabled, and clients get no privileges beyond what a policy allows. `user_id` is repeated on child tables so each policy is a single cheap comparison (`user_id = (select auth.uid())`, wrapped in `select` so Postgres evaluates it once per query).

| Table | Purpose | Notes |
| --- | --- | --- |
| `profiles` | One per user: `id` (= `auth.users.id`, cascade), `display_name`, `created_at`, `is_admin` | Created by a trigger on sign-up. Users may update only `display_name` (column-level grant), so `is_admin` can only be set by the database owner. |
| `checklists` | A user's saved checklists: `name`, `description`, `items jsonb`, `updated_at` | Items are validated by the same schema as today (`parseChecklist`) in server code, and size-limited by a check constraint. |
| `reviews` | One review session: `title`, `checklist jsonb` (a snapshot, so editing a saved checklist never changes an old review), `status`, timestamps | |
| `documents` | One per uploaded PDF: `file_name`, `storage_path`, `page_count`, `size_bytes`, `pages jsonb` (extracted page text), `status`, `error`, `expires_at` | Cascade from `reviews`. `expires_at` drives retention. |
| `answers` | Verified result per document and question: `item_id`, `status`, `quotes jsonb`, `dropped_quotes jsonb`, `explanation`, `readout jsonb` | Unique on `(document_id, item_id)`. Written only after the server ran `verify.ts`. |
| `usage` | One row per model call: `user_id`, `document_id`, `model`, tokens, `cost_usd`, `latency_ms`, `day`, `state` | Survives deleting a document (`on delete set null`) so spending history stays true. If an account is deleted, `user_id` is set to null: the row keeps only counts and cost, never content. Clients can read their own rows and write none. |
| `share_links` | `token` (32 random bytes, base64url), `review_id`, `include_pdf`, `show_owner`, `expires_at`, `revoked_at` | Owner can create, read, revoke, delete. Public reads go through a function, below. |

Storage: a private bucket `pdfs`, 20 MB limit, PDF mime type only, paths `{user_id}/{review_id}/{document_id}.pdf`.

### Policies

- Every table: explicit `select`, `insert`, `update`, `delete` policies for `authenticated` only, each limited to `user_id = (select auth.uid())`. No policy for `anon`. Inserts also check that the parent row (review, document) belongs to the same user, so a user cannot attach a row to someone else's review.
- `usage`: select own only. No insert, update or delete policy, so only server code (secret key) or a `security definer` function can write.
- `profiles`: select own, update own, with `update` granted only on `display_name`. No insert or delete policy (trigger and cascade do those).
- `storage.objects`: policies on bucket `pdfs` allow select, insert, update and delete only when the first folder of the path equals the caller's `auth.uid()`.
- Cross-user access is limited to three narrow, reviewed paths, each with a fixed `search_path` and a written purpose:
  1. `shared_review(token)`: returns one review's questions, answers and verified quotes if the token exists, is not revoked and has not expired. Granted to `anon`. It returns no user id, and returns the owner's display name only if `show_owner` is set.
  2. `claim_review_slot(...)`: the atomic quota check (Phase 4). Server only.
  3. Admin aggregates (Phase 8): `admin_stats()` checks `is_admin` itself and returns counts and sums only.

### Limits (Phase 4)

The decision is a pure TypeScript function (`decideLimits`), tested. The atomic part is SQL: `claim_review_slot` takes a per-user advisory lock, counts the user's documents for the UTC day and the global calls for the day, and inserts a `usage` row in state `reserved` in the same transaction, so two simultaneous requests cannot both slip under a limit. A call that fails before the model is reached is released; one that reached the model is counted. Variables: documents per user per day (default 10), pages per document (60), file size (20 MB), global model calls per day (default 16, see Budget below).

### Routes

| Route | What it does |
| --- | --- |
| `proxy.ts` | Refreshes the Supabase session cookie (`getClaims()`). Does no authorization itself. |
| `GET /auth/callback` | Exchanges the Google code for a session, then redirects to a same-origin path only. |
| `POST /auth/signout` | Ends the session. |
| `/history`, `/history/[id]` | Saved reviews: list, rename, delete, reopen with the PDF viewer (short-lived signed URL). |
| `/usage` | The user's remaining allowance and reset time. |
| `/settings` | Account: download my data, delete my account. |
| `/privacy` | Plain-language privacy page. |
| `/s/[token]` | Read-only shared review, rendered on the server. |
| `/admin` | Owner dashboard, gated by `is_admin` on the server. |
| `POST /api/review` | Extended: signed-in uploads check limits, store the PDF and text, save answers as they finish. Signed-out and demo behaviour is unchanged. |
| `GET /api/cron/retention` | Deletes expired PDFs and rows. Protected by `CRON_SECRET`. |

Every route handler validates input with zod, checks authentication, and checks ownership. A test-only login (`/auth/test-login`) exists only when `VERBATIM_E2E_AUTH=1` and it refuses to run on Vercel or in a production build; a unit test proves that.

### Risks and how I am handling them

| Risk | Handling |
| --- | --- |
| The secret key leaks to the browser | Only imported in `src/lib/supabase/admin.ts` (marked `server-only`). A test greps the built client bundle for the key's prefix and fails if found. |
| RLS mistakes expose data | Default deny, explicit per-operation policies, and a two-user test script that tries to read, change and delete user A's rows and files as user B. |
| Quota races or bypass | Atomic SQL claim, server-side only, pure decision function with tests. |
| Orphaned files after deleting rows | Deletion goes through server code that removes the storage object first, then the row. The retention job does the same. Tested. |
| Free tier limits | The free plan has small database and storage quotas and may pause an idle project (check the current plan page). Page text is stored once per document, retention keeps it small, and the deploy guide says how to check usage. |
| Google consent screen "Testing" mode | Testing mode only allows listed test users and short-lived sessions. `docs/SETUP_SUPABASE.md` covers publishing it (only basic scopes are requested, which normally needs no Google review). |
| Session reads and `cacheComponents` | The landing page stays static. Only the account menu and signed-in pages read the session, behind `<Suspense>`. |
| An e2e test hitting a real database | Test users have an `e2e-` prefix, are created and deleted by the test, and the guide suggests (optionally) a second free project just for tests. |
| Logging document content | Server code logs only ids, counts, timings and error messages. A test greps the route code for logging of request bodies. |
| The in-memory demo limiter does not span serverless instances | Signed-in limits are in the database (exact). The demo limiter stays as a second guard for signed-out visitors, and the guide says to set a spend limit in the Anthropic console. |

### Phase checklist

0 Plan and setup guide (this entry) · 1 Database and storage · 2 Sign-in · 3 Saved reviews and history · 4 Limits · 5 Files and retention · 6 Checklists and sharing · 7 Privacy and account controls · 8 Owner dashboard · 9 Hardening · 10 Tests · 11 Deploy and docs.

### Budget

The project's API budget is $30: $15 eval, $10 live website, $5 development (`CLAUDE.md`, ledger in `docs/BUDGET.md`). The live site's default global cap is **16 model calls a day**, which is about $4.94 a month if every call is used, at the measured cost of the two saved sample runs ($0.0118 and $0.0088, so about $0.0103 each). That keeps a month near $5 and fits two months inside the live bucket. A test (`tests/budget.test.ts`) recomputes this from the saved results and fails if the default drifts away from $5 a month. Real documents are longer than the samples, so the page limit (60) and the per-user limit also protect the budget. Unused-cap days cost nothing.

## Progress

### Phase 0: Plan and setup guide (done)

The plan above, `docs/SETUP_SUPABASE.md`, and the new variables in `.env.example`. Stopped here for the Supabase and Google setup.

### Phase 1: Database and storage (done)

- **Connection checked:** Postgres 17 on the project, empty `public` schema, roles `anon`, `authenticated`, `service_role` present. Google sign-in is not enabled yet (expected, see "Not verified without Google" below).
- **Migrations** (`supabase/migrations/`, applied by `npm run db:migrate`, which records each file in `_verbatim.migrations` and runs each in a transaction):
  - `0001_core_tables.sql`: the seven tables, indexes, RLS, explicit grants and policies.
  - `0002_functions.sql`: the sign-up trigger, `is_admin()`, `claim_review_slot()` (the atomic quota check), `shared_review()` and `admin_stats()`.
  - `0003_storage.sql`: the private `pdfs` bucket (20 MB, PDF only) and its policies.
- **Changes to the suggested design** (the brief allowed this if logged):
  - **Pipeline output is written by the server only.** `documents`, `answers`, `usage` and `share_links` can be read and deleted by their owner but not inserted or edited by the client. Reason: if a user could write their own `answers` row they could forge a "verified" quote and then share it as if the code had checked it, which breaks "no verified quote, no answer". They also could not be allowed to write `usage` (quota bypass), mint weak share tokens, or edit extracted text. What users can write directly: their display name, their saved checklists, and a review's title (column-level grants).
  - **Uploads to storage are server-only** too (policies allow the owner to read and delete). Otherwise a user could skip the quota and fill the bucket by calling the storage API.
  - **`usage` survives deletion:** `user_id` and `document_id` are `on delete set null`, so cost history stays true after an account or document is deleted. The rows hold counts and cost, never content.
  - **`claim_review_slot` takes the model name.** Calls with model `mock` count toward each user's daily documents (so limits are testable) but not toward the global money cap, because they cost nothing.
  - `shared_review()` omits page text, thrown-out quotes and the explanation of any thrown-out answer.
- **Grants:** every table starts with `revoke all` from the API roles and grants only what a policy backs, because this project's automatic grants are off (default ACLs on the project are also inconsistent between owners, so nothing relies on them).
- **Test:** `npm run db:rls-test` (`scripts/rls-test.ts`). It creates two throwaway users (`e2e-rls-...@example.test`), seeds user A's data and file the way the server writes it, and runs 62 checks: A can read their own data; B reads nothing of A's (rows, files, listing, signed links); B cannot change or delete A's rows or file and A's data is untouched afterwards; users cannot write server-only data, make themselves admin, or upload straight to the bucket; a signed-out visitor gets a permission error (no grant) on every table; the quota and admin functions are not callable by users; shared links work only for a valid, unrevoked token and leak no user id or page text; **8 simultaneous quota claims against a limit of 3 grant exactly 3**; deleting a user removes their rows and leaves anonymous usage rows. Cleans up after itself. Result on this project: **62 of 62 passed.**

### Phase 2: Sign-in (done)

- **Packages:** `@supabase/supabase-js` and `@supabase/ssr` (the current server-side auth helpers), `server-only` (makes a mistaken client import of server code a build error), and `pg` (dev only, for the migration script).
- **Clients** (`src/lib/supabase/`): `browser.ts` (publishable key only), `server.ts` (acts as the signed-in user through their cookie, so RLS applies; `currentUser()` uses `getClaims()`, which checks the token signature), `admin.ts` (the secret key, `server-only`, the only place it is read), `config.ts`.
- **`src/proxy.ts`** refreshes the session cookie with `getClaims()`. It skips requests with no `sb-` cookie, so the landing page costs nothing extra. It authorizes nothing.
- **Routes:** `/auth/callback` (swaps the code for a session, redirects only to a path on this site, and turns a cancelled or failed sign-in into a message on the home page), `/auth/signout`, and the test-only `/auth/test-login`.
- **Test-only login:** needs `VERBATIM_E2E_AUTH=1` and answers 404 on Vercel or in a production build whatever the variable says (`testAuthAllowed`, unit tested including `VERCEL`, `VERCEL_ENV`, `VERCEL_URL` and `NODE_ENV=production`).
- **Signed out:** the landing page, live quote check and saved sample results work exactly as before. The upload area says "Sign in with Google to review your own documents." The server enforces it: a signed-out request that sends a file gets 401 (`auth_required`); named samples still work, with the in-memory limiter (skipped for mock runs outside demo mode, because they cost nothing). `/api/inspect` also needs a session.
- **Signed in:** a small account menu in the header (name, email, History, Usage, Settings, Sign out, and Owner dashboard for admins). It is in the header, so it does not count against the 10-control budget of the results screen. The upload area appears with the retention note.
- **Errors:** cancelled and failed sign-ins show a message; an expired session returns 401 with a stable code (`requireUser` in `src/lib/api-auth.ts`); if Google is not enabled in the project the Sign in button says so ("Google sign-in is not turned on for this site yet.") instead of sending the person to an error page.
- **First sign-in:** if the browser has saved checklists, a toast offers to add them to the account (once per account per browser), through `POST /api/checklists` (validated with the same checklist schema, under RLS).
- **Tests:** `tests/auth-safety.test.ts`; `e2e/auth.spec.ts` (7 tests); all existing e2e tests that upload now sign in through the test-only login first.

## Not verified without real Google sign-in

Google sign-in is not set up yet, so these could not be checked against the real thing. Everything else uses the test-only login, which creates a real Supabase user and session.

- The Google round trip itself: the consent screen, the redirect to Supabase and back, and `/auth/callback` exchanging a real code. The callback's error branches and its redirect safety are tested; the success branch is not.
- That the profile row's display name comes from Google's `full_name` or `name` (the trigger reads both and falls back to the email's first part; tested only with `full_name` set by the test login).
- Redirect URL allow list and Site URL settings in Supabase.
- Publishing the consent screen, and what Google asks for.
- Session expiry and refresh across a real long-lived session (the proxy code follows the documented pattern; only the expired-session response is tested).

### Phase 3: Saved reviews and history (done)

- **Saving:** a signed-in user's run first creates a review (`POST /api/reviews`), then each document is sent to `POST /api/review` with the review id. When a document finishes, the server stores the PDF (private bucket, `{user}/{review}/{document}.pdf`), the extracted page text, and one row per answer, with a readout for each verified quote worked out from the page text (so a shared page can show it without holding the document). A document that fails is saved as a failed document, so it shows in the review and can be retried. The review's status is derived from its documents (`done`, `partial`, `error`). The model call, prompt and quote check are exactly as before; saving happens after `verify.ts` has run.
- **Who writes what:** these writes use the secret key, after the route has established the user from the session and every query also filters on that user id (`src/lib/review-store.ts`). Reads of saved data use the user's own session, so RLS applies. A thrown-out answer's explanation is not stored at all.
- **History** (`/history`): the list (title, date, document count, verified / not in document / thrown out), rename (a column-level grant on `title`), and delete behind an inline confirmation. **Delete is real:** the stored PDFs are removed first, then the rows (answers, documents and share links go by cascade), and if the files cannot be removed nothing is deleted. A test checks that rows and the file are gone.
- **Opening a saved review** (`/history/[id]`): the whole workspace again, with the PDF (signed links valid for 5 minutes, fetched as the page opens), highlights, and the header showing "History / title". Someone else's review looks exactly like one that does not exist (404), tested with a second user. Signed out, it asks you to sign in.
- **Ask a new question** on a saved review sends only the document id: the server reads the stored page text (as the user, under RLS), runs the same model call, saves the new answers and adds the questions to the review's checklist snapshot. After a reload the new row is still there.
- **Browser session restore** (IndexedDB) now only applies to signed-out sample use, as the brief says: it is not read or written for signed-in people or inside a saved review.
- **Bug found by the tests:** reading a PDF hands its buffer to a pdf.js worker, which left the stored copy empty, so saved PDFs were zero bytes and could not be shown. The route now extracts text from a copy. The e2e test that reopens a saved review and checks the PDF highlights caught it.
- **Next.js note:** with `cacheComponents`, navigating away keeps the previous page mounted but hidden, so tests that count elements use `:visible`.
- **Tests:** `tests/saved-review.test.ts` (row mapping, status, titles, checklist merge); `e2e/history.spec.ts` (5 tests: saved and reopened with the PDF, ask a question on a saved review, rename and real delete, another user's review, signed out).

### Phase 4: Limits that protect the owner's money (done)

- **Variables:** `VERBATIM_LIMIT_DOCS_PER_DAY` (10), `VERBATIM_LIMIT_PAGES` (60), `VERBATIM_LIMIT_FILE_MB` (20), `VERBATIM_GLOBAL_DAILY_CALLS` (16, from the budget work). Read by `limitsFromEnv` (`src/lib/limits.ts`), which falls back to the default for anything that is not a positive whole number.
- **Decision logic is pure and tested** (`tests/limits.test.ts`): `checkDocument` (size, pages, and a scan with no text), `claimMessage` (which limit, when it resets), `untilText`, `allowance`.
- **The atomic part is SQL:** `claim_review_slot` (migration 0002) takes one lock, counts the user's calls for the UTC day and the paid calls for everyone, and inserts a `reserved` usage row in the same transaction. The route calls it **before** the model call. Mock calls count toward the per-user limit (so it is testable) but not toward the global money cap.
- **Order in `/api/review`:** file size (before streaming, 400) → text extraction → page count and scan check → quota claim → model → record tokens, cost and latency on the reservation (`finishUsage`) → save the document. A request refused for any limit is not saved as a failed document. A call that fails before the model is reached is released and costs nothing; one that reached the model and failed is marked `failed` and still counts.
- **Signed-out sample runs** also claim a slot (no user, so only the global cap applies), on top of the in-memory per-IP limiter, which stays as a second guard.
- **Messages:** "You have used your 10 documents for today. It resets at 00:00 UTC (in 5 hours)." / "Verbatim has reached its daily limit for reviewing new documents ... The sample documents still work." / "That file is 25 MB. The limit is 20 MB." / "That document has 61 pages. The limit is 60 pages." / the scan explanation. The upload area shows the size and page limits and warns about a PDF over the page limit before running.
- **Usage page** (`/usage`): documents used today of the limit, what is left, when it resets, the limits, and the last 14 days. It reads the user's own `usage` rows.
- **Bug found:** with a `proxy.ts`, Next.js copies request bodies into memory and stops at 10 MB, which would have cut a 20 MB upload short. The proxy no longer runs for `/api/review` and `/api/inspect` (they read the session themselves).
- **Tests:** the RLS script now also checks the global cap (a cap of 0 refuses, the cap lets exactly the remaining calls through, a mock call does not count): 65 of 65. `e2e/limits.spec.ts`: **12 simultaneous reviews against a limit of 10 produced exactly 10 runs and 2 refusals**, the Usage page shows 10 of 10, the page shows the refusal message, and 61 pages, a scan, an unreadable file and a 21 MB file are each refused with the right message and cost nothing.

### Phase 5: Files and retention (done)

- **Files:** uploads go to the private `pdfs` bucket (done in Phase 3), written by the server only. The extracted page text is stored on the document row, so reopening a review or asking a new question needs no re-extraction.
- **Retention:** `VERBATIM_RETENTION_DAYS` (default 30) sets each document's `expires_at` when it is saved. `GET /api/cron/retention` deletes what is due: the stored files first, then the rows (answers and share links go by cascade), then any review left empty and older than the period. If the files cannot be removed the rows are kept and the next run tries again. It works in batches and reports only counts. **It is protected by `CRON_SECRET`:** it needs `Authorization: Bearer <secret>`, compares in constant time, and refuses everyone when the secret is missing or shorter than 16 characters, so it cannot be open by accident. `vercel.json` schedules it daily at 03:17 UTC (Vercel's Hobby plan allows one run a day).
- **Told to users:** the upload area says "Kept for 30 days, then deleted. Your documents are visible only to you." (the number comes from the server setting), a saved review says "kept until <date>", and the Usage page lists it.
- **Scanned PDFs:** a PDF with no text layer is refused before any model call with an explanation ("It looks like a scan (a picture of pages), and reading scans is not supported yet. A PDF saved or exported from a word processor will work."). The upload area warns about it as soon as the file is read.
- **Tests:** unit tests for the retention setting, expiry, which documents are due, and the secret check (including no secret, a short secret and a non-Bearer header). `e2e/retention.spec.ts`: a missing or wrong secret deletes nothing; with the right secret an expired document, its answers and its file are gone while a document with 20 days left is untouched.

### Phase 6: Checklists and sharing (done)

- **Saved checklists sync to the account.** Signed in, Save writes to the `checklists` table (through `/api/checklists`, validated with the same schema, under RLS, up to 50 per user, same name replaces) and the Templates dialog lists them; signed out they stay in the browser as before. Import, export and share-by-link are unchanged. A test saves one, reloads, finds it, deletes it, and checks the row.
- **Sharing a saved review.** More, then "Share this review" (shown only for a saved review). Options: include the PDF itself (off), show my name (off), and how long it works (7, 30, 90 days or until revoked). The token is made on the server from 32 random bytes (43 URL-safe characters; a client cannot choose one: there is no insert privilege). The owner can list, copy and revoke links; up to 10 active per review.
- **The shared page** (`/s/[token]`) is rendered on the server with **no session and only the publishable key**, by calling the `shared_review(token)` database function. It shows the questions, answers and verified quotes with page numbers, the stored readout, the "not legal advice" note, and the owner's name only if they opted in. It never contains a user id, page text, a storage path, a thrown-out answer's explanation, or the PDF unless opted in. It is `noindex` with a no-referrer policy.
- **The PDF for a shared link** (`/s/[token]/pdf/[docId]`) checks the token through the same function, requires the opt-in and that the document belongs to that review, and only then reads the file with the secret key (a visitor has no storage access).
- **A wrong, malformed, revoked or expired token all look the same:** the "That page doesn't exist" page, with no review content (tested for a wrong token, a short one, a long one, a path-like one, a revoked one, an expired one, and the right token with the wrong document).
- **Known limitation:** the not-found page for a bad token is delivered with HTTP status 200, not 404, because the page streams (the status is sent before the lookup finishes). The content is the same "does not exist" page and the head carries `noindex`. Fixing it needs the lookup before streaming starts, which `cacheComponents` does not allow for a dynamic route without a Suspense boundary.
- **Tests:** `tests/share.test.ts` (token shape and randomness, links, expiry, status); `e2e/sharing.spec.ts` (4 tests): account checklists, a link visible to a signed-out visitor with no PDF link and no owner name and no user id in the HTML, revoke, opt-in PDF and name (and the PDF really is a PDF), and every kind of bad token.

---

### Phase 7: Privacy and account controls (done)

- **`/privacy`:** a plain-language page: what is stored, for how long (the number comes from the server setting), that documents are sent to the Claude API to be reviewed, that nothing is used for advertising, and how to delete everything. Linked from the footer, the Help menu and the landing page. A "Not legal advice" line sits under the results.
- **`/settings`:** the account name and email, "Add this browser's saved checklists", "Download all my data" and "Delete my account and all data". Signed out, it asks you to sign in.
- **Download:** `GET /api/account/export` returns a zip with `data.json` (checklists, reviews, questions, answers, usage records, document list) and the uploaded PDFs. The zip is written by hand in `src/lib/export.ts` (no extra package). Share links are listed without their addresses, so the export never contains a working link.
- **Delete:** `DELETE /api/account` needs the exact phrase `delete my account`, removes every stored file first, then the sign-in user (the rows go by cascade). If files cannot be removed nothing else is deleted. Usage rows stay as counts with no user attached.
- **Tests:** `tests/export.test.ts` (zip round trip, names, the exported JSON). `e2e/account.spec.ts` (4 tests): the privacy page, signed-out settings, a download whose zip has the data and the PDFs and no share secret, and deletion (wrong phrase refused, then rows, files and the sign-in are gone). Run 4 times in a row, all passing.
- **Test fix:** the download test first used a loose `/token/i` check that matched the harmless `inputTokens` field. It now inserts a share link and checks that its secret is absent. The deletion test waits for exactly one confirm box, because in dev mode the panel can exist twice for a moment while the page streams in.
- **Dev-only notice, not new:** the dev server prints "unstable value `Date.now()` while prerendering" for `/settings`, as it already does for `/history` and `/history/[id]`. It comes from reading the session at request time behind Suspense. I will check that `npm run build` is clean in Phase 10.

### Phase 8: Owner dashboard (done)

- **`/admin`:** six totals (users, reviews, documents, model calls, total cost, cost per document) and a bar chart of model calls per day for the last 30 UTC days, with the same numbers in a "Show as a table" section. Mock runs are not counted. Aggregates only: no emails, no document names, no content. The page has `noindex` and no link anywhere; you open it by address.
- **Who can see it:** the page calls `admin_stats()` **as the signed-in user** (not with the secret key). That database function refuses anyone whose `profiles.is_admin` is false, and the page also shows the "That page doesn't exist" page to signed-out visitors and to any error, so a non-admin learns nothing, not even that the page exists. `is_admin` cannot be set from the app (column grants), only in the SQL editor.
- **Numbers come straight from the database:** `src/lib/admin-stats.ts` checks the shape with zod, fills the days with no calls as zero, and computes cost per document as total cost over documents that were billed ("none yet" when there are none). The chart is plain SVG drawn on the server (no chart package).
- **Tests:** `tests/admin-stats.test.ts` (6 unit tests: totals, cost per document, no billed documents, the 30-day series including month and year boundaries, a wrong shape refused, small amounts). `e2e/admin-dashboard.spec.ts` (3 tests): signed out gets the not-found page and no numbers; a signed-in non-admin gets the same; an admin sees all six totals and the chart, and the page holds no email. Run 3 times in a row, all passing. The e2e admin test promotes its own throwaway user, and it adds no usage rows, so your real numbers are not touched.
- **Same dev-only quirk as Phase 7:** in `npm run dev` the page can exist twice in the DOM for a moment while it streams in, so the tests wait for exactly one copy. To check in Phase 10 with a production build.

### Phase 9: Hardening (done)

**What I changed**
- **Rate limits for signed-in actions** (`src/lib/action-limits.ts`): uploads 60 per user per 10 minutes (reading a PDF with `/api/inspect` counts too, so about 30 documents) and 200 per address per 10 minutes (`VERBATIM_UPLOAD_PER_IP`); saves, renames, deletes and share changes 60 per user per minute; the data download 5 per user per hour. A refused request gets 429 with `Retry-After` and a plain message, and a refused request counts for nothing. These are in memory (one set per server instance), so they protect the server, not the bill. **The bill is protected by the database quota from Phase 4**, which is exact. Signed-out sample runs keep the per-address limiter and the global daily cap.
- **No internals in error messages** (`src/lib/public-error.ts`): the review and inspect routes used to send any error's text to the page. Now our own messages (limits, "Could not save the review.", an unreadable PDF) pass through, and anything else (a database error, a model SDK error) becomes "Something went wrong while reviewing this document. Try again in a moment." A missing model key says the site is not set up, without naming the variable. The same sanitised text is what gets stored on a failed document.
- **Share revoke** now checks the exact token shape (43 URL-safe characters) before touching the database.
- **Security headers on every response:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`, a `Permissions-Policy` that turns off camera, microphone, location and payment.
- **A bundle scanner** (`npm run check:bundle`, after a build): fails if the value of any secret in the environment, a key-shaped string (`sb_secret_`, `sk-ant-`), a secret variable's name or a database URL with a password is in `.next/static`. It prints where, never the secret.

**Review of every route (all 16 route handlers)**

| Route | Who may call | Input check | Ownership |
| --- | --- | --- | --- |
| `/api/checklists` GET, POST, DELETE | signed in | zod + checklist schema, max 50 | RLS (own rows only) |
| `/api/reviews` POST | signed in | zod + title + checklist schema | creates under the caller's id |
| `/api/reviews/[id]` PATCH, DELETE | signed in | uuid, title | RLS; wrong owner gets 404 |
| `/api/documents/[id]` DELETE | signed in | uuid | RLS; 404 |
| `/api/shares` GET, POST, DELETE | signed in | zod, token shape | review must be the caller's (404); max 10 active links; token made on the server |
| `/api/account` DELETE, `/api/account/export` GET | signed in | exact phrase | the caller's own id only |
| `/api/review` POST | samples: anyone (per-address limiter and global cap); uploads and saved documents: signed in | file size, uuid, checklist schema | the review and document are read as the caller (RLS) |
| `/api/inspect` POST | signed in | file size, PDF parse | none needed (nothing is stored) |
| `/api/cron/retention` GET | `CRON_SECRET`, constant-time compare, refuses when unset or short | none | n/a |
| `/s/[token]/pdf/[docId]` GET | the share token | token shape, uuid | the document must belong to the shared review and have the PDF opt-in |
| `/api/samples/[name]`, `/api/config` | anyone | fixed list / none | public data only |
| `/auth/callback`, `/auth/signout` | anyone | redirect target limited to this site | n/a |
| `/auth/test-login` | nobody outside e2e (404 unless `VERBATIM_E2E_AUTH=1`; never on Vercel or a production build) | n/a | only removes `e2e-...@example.test` users |

**Findings, and what I did**
1. **Fixed:** raw error text could reach the page (see above).
2. **Fixed:** no limits on signed-in request volume (see above).
3. **Fixed:** share revoke only checked the token's length.
4. **Checked, no change needed:** the secret-key client is imported only by server code; no browser file can reach it, a secret, or the model client (a test walks every import chain from every client component). Nothing in `src` writes to a log at all, so a log cannot hold document content or a name. Every `NEXT_PUBLIC_` variable is a public one.
5. **Known limitation, not fixed: no Content-Security-Policy.** A useful one needs a per-request nonce for Next.js's own scripts, which costs static rendering of the pages. The risks a CSP reduces (injected script) are lowered here by React's escaping, no `dangerouslySetInnerHTML` on user text, and shared pages that render only plain text. Worth adding later if the site grows.
6. **Known limitation: the in-memory rate limits do not span serverless instances** (as in Phase 4). Set a spend limit in the Anthropic console, as the deploy guide says.
7. **Known limitation: a share link is a bearer token.** Anyone who has the address can read the shared review until it is revoked or expires. That is the design, and the page says so; links can expire and be revoked, and are capped at 10 per review.

**Tests added**
- `tests/hardening.test.ts` (7): the limiter (allowance, wait time, sliding, per key), the rules and their settings, the wait message, and the error filter (our messages pass; database, SDK and connection errors are replaced; the key name is not shown).
- `tests/security.test.ts` (7): no client code reaches a server-only module or a secret (checked by walking imports, and I confirmed it fails when I add a forbidden import); secret names appear only in a short list of server files; no secret-looking `NEXT_PUBLIC_` name; server-only markers; no logging anywhere in `src`; every route checks who is asking or is on a public list with a reason; every route that reads input validates it.
- `e2e/hardening.spec.ts` (8): signed out, every account route answers 401; the cron and share-PDF routes refuse strangers; a second user cannot read, rename, share or delete the first user's review or checklist (404 and nothing changes); bad input gets a short 400 with no internals; hammering a route gets 429 with `Retry-After`; the data download is limited to 5 an hour; the headers are present.

### Phase 10: Tests (done)

Everything below was run at the end, in this order, on the final code of Phases 0 to 9.

| Check | Result |
| --- | --- |
| `npm run lint` | clean, no warnings (I removed the last one, an unused import in `scripts/rls-test.ts`) |
| `npm run typecheck` | clean |
| `npm test` (unit) | 190 of 190 |
| `npm run db:rls-test` (two real users against your Supabase project, no model calls) | 65 of 65 checks |
| `npm run build` | succeeds; no warnings or errors in the output |
| `npm run check:bundle` | scanned 27 files in `.next/static`: no secret value, key-shaped string, secret variable name or database URL. I also proved the scanner can fail: with a variable set to a string I knew was in the bundle, it reported the file and the variable's name (not the value) and exited with an error |
| `scripts/e2e-copy.sh` (the whole browser suite, mock model, real database) | 62 tests: 61 passed in the full run, and the one that failed was fixed and passed 3 more times in a row (see below). It ran twice in full; the second full run had 61 passing and one failing, a different test each time, both for the reason below |

**What the failures were (all test problems, none in the app).** In `npm run dev` the page can keep a hidden copy of the previous render in the page, so a text locator can match two elements (one hidden). That showed up three times: the delete-account test (Phase 7), the owner dashboard test (Phase 8) and, in the full suite, `limits.spec.ts` and `hardening.spec.ts`. In each I kept the assertion and made the locator specific (wait for exactly one, or look at the visible one). Nothing was skipped, deleted or loosened. **The same thing does not happen in a production build**, and the `Date.now()` notice I mentioned in Phase 7 does not appear in `npm run build` at all, so it is a dev-server message only.

**Covered by the e2e suite in mock mode:** the signed-out sample flow, sign-in (test-only login that cannot run in production), upload and review, reopening from History, asking a new question on a saved review, share and revoke (including bad tokens), account deletion, the data download, limits (12 simultaneous reviews against a limit of 10 gives exactly 10 runs), retention, the owner dashboard, and the hardening checks. **Unit tests cover:** limits, retention, share tokens, data export, admin numbers, rate limits, error filtering and the security checks.

**Test users:** the failed runs left 4 throwaway `e2e-...@example.test` users in your Supabase project (the cleanup step runs after a test, and those tests stopped early). I removed those 4 and nothing else; the project now has 0 users, so the first real sign-in will be the first one. Real API cost of this phase: $0 (mock model only; the Supabase checks use no model).

### Phase 11: Deploy and docs (done)

- **`docs/DEPLOY.md` is finished:** the spending settings (unchanged), then Vercel variables split into public and server only (and the ones never to set), the sign-in addresses for your production domain (Google and Supabase, which are different places), the scheduled deletion job and how to test it with one `curl`, **the exact SQL to make your own account the owner** (with a check query and a way to undo it), and a pre-launch checklist.
- **README and `docs/HOW_IT_WORKS.md`** now describe accounts, saved reviews, sharing, retention, data download and deletion, the owner dashboard, the limits and the safety design. README accuracy rule 4 used to say nothing is stored on a server; it now says that is true signed out and explains what signed-in storage means. New scripts (`db:rls-test`, `check:bundle`, `test:e2e`, `db:migrate`) are listed.
- **`.env.example`** lists the new `VERBATIM_UPLOAD_PER_IP`.
- **Budget:** no real API calls were made in this build session (mock model only), so `docs/BUDGET.md` is unchanged: Eval $15.00, Live $10.00, Development $4.9794 left.

---

## Final summary

**What Verbatim 1.0 adds to the first version, all behind the same rule: no verified quote, no answer.**
1. Google sign-in, with saved reviews and History (reopen with the PDF, rename, delete, ask new questions later).
2. Account checklists, and read-only share links (optional PDF, optional owner name, expiry, revoke).
3. Limits that protect your money: per user per day, a global daily cap, page and size limits, all claimed atomically in the database before any model call.
4. Retention: uploaded PDFs and results are deleted after 30 days by a daily job.
5. Privacy page, settings, "Download all my data" and "Delete my account and all data".
6. An owner dashboard at `/admin` with real totals from the database.
7. Hardening: rate limits, no internals in error messages, security headers, a bundle scanner, and tests that fail if client code can reach a secret.

**State of the checks (end of Phase 10):** lint clean, typecheck clean, 190 unit tests, 65 RLS checks, a clean production build, no secrets in the browser bundle, and the full browser suite passing in mock mode.

**What I could not verify, because it needs real Google sign-in or real money:**
- The Google sign-in itself (consent screen, the redirect back, a real profile name). Everything after sign-in is tested through the test-only login. The "Not verified without real Google sign-in" section above lists the details.
- Behaviour with a real Claude call on an uploaded document of your own: the saved-review and quota path is tested with the mock model, and the real model path is the same code the sample runs used.
- The deployed site: Vercel variables, the cron call from Vercel, and the production domain's redirect addresses. `docs/DEPLOY.md` says how to check each.

**Known limitations (also written where they apply):** no Content-Security-Policy; the in-memory rate limits do not span serverless instances (the database quota does); a share link is a bearer token; the not-found page for a bad share token is served with status 200; Supabase's free plan may pause an idle project.

## Click-through checklist (about 15 minutes, on the deployed site)

Do this once after deploying and after you have followed `docs/DEPLOY.md`. Tick each line.

1. [ ] Signed out, open the home page. Click "Try a contract". Results appear with highlighted quotes. Nothing asks you to sign in.
2. [ ] Signed out, open `/history`, `/settings`, `/usage` and `/admin`. Each shows a sign-in prompt or "That page doesn't exist". None shows anyone's data.
3. [ ] Click "Sign in with Google" and sign in with your own account. You land back on the site, signed in, with your name in the account menu.
4. [ ] Run the SQL from `docs/DEPLOY.md` section 4 to make this account the owner. It says `UPDATE 1`.
5. [ ] Open `/admin`. You see six totals and a chart. Open the same address in a private window signed out: "That page doesn't exist".
6. [ ] Upload a small text PDF of your own. Review it with a template. Each answer has a quote and a page number, and clicking one highlights it on the page. This is the one step that calls Claude and costs about a cent.
7. [ ] Open History. The review is there. Reopen it: the PDF and answers load without a new model call. Rename it, then ask one new question.
8. [ ] Open `/usage`. It shows your documents used today and when the count resets.
9. [ ] Create a share link (leave the PDF and name options off). Open it in a private window: you see the questions, answers and quotes, no PDF link and no name. Then turn the options on in a new link and check they appear.
10. [ ] Revoke the first link. Reload it in the private window: "That page doesn't exist".
11. [ ] Open Settings and download your data. The zip has `data.json` and your PDF, and no share link addresses.
12. [ ] Open the privacy page. It names the retention period you set.
13. [ ] Upload a scanned PDF (a picture of a page), if you have one. You get the plain "looks like a scan" message and nothing is charged.
14. [ ] In the Anthropic console, check that the spend limit is set and that the cost of step 6 appears.
15. [ ] Last: delete the test review from History. Only if you want a clean start, also use "Delete my account and all data" in Settings and sign in again (you will be a new, empty account, so repeat step 4 to be the owner again).

Run `/api/cron/retention` once by hand as in `docs/DEPLOY.md` section 3 and confirm you get counts with the secret and `401` without it.

---

## Where I stopped

**Done and committed:** all phases, 0 to 11. Nothing is in progress. Unit tests 190 of 190, typecheck clean, lint clean, build clean, no secrets in the browser bundle, RLS 65 of 65, browser suite passing.

**What is left is yours:** the steps below, then the click-through checklist above.

**Things only you can do or decide (unchanged):** set up Google sign-in (steps 4 to 6 and 9 of `docs/SETUP_SUPABASE.md`). The "Not verified without real Google sign-in" section above lists what could not be tested without it. Also, to make yourself the owner for the dashboard (`/admin`), run the SQL in `docs/DEPLOY.md` section 4 after you first sign in, because the app cannot grant it.
