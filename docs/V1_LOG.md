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
