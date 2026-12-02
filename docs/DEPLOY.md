# Deploying Verbatim

This is the whole path from this repository to a live site, in the order to do it. Setting up Supabase and Google sign-in is in `docs/SETUP_SUPABASE.md`; this file covers Vercel, the variables, the scheduled deletion job, making yourself the owner, and the checklist to run before you tell anyone. The spending settings come first, because they matter most.

## Spending settings

The project's API budget is $30 in total: $15 for evals, $10 for the live website, $5 for development (`CLAUDE.md`, `docs/BUDGET.md`). The live site is meant to cost about **$5 a month**.

| Variable | Default | What it limits |
| --- | --- | --- |
| `VERBATIM_GLOBAL_DAILY_CALLS` | **5** | Model calls per UTC day across all users. The most important one. |
| `VERBATIM_LIMIT_DOCS_PER_DAY` | 10 | Reviewed documents per signed-in user per UTC day. |
| `VERBATIM_LIMIT_PAGES` | 60 | Pages per document. |
| `VERBATIM_LIMIT_FILE_MB` | 20 | File size. |
| `VERBATIM_RATE_PER_IP`, `VERBATIM_RATE_WINDOW_MIN`, `VERBATIM_DAILY_CAP` | 6, 60, 100 | The signed-out demo limiter (in memory, per server instance). Sample reviews only, so it is a second guard. |

**Why 5.** The three saved real runs cost $0.0118 (contract), $0.0088 (privacy policy) and $0.0754 (research paper), an average of about $0.033 each. 5 calls a day for 30 days at that price is $4.90. So the cap holds a month near $5 even if it is used up every single day, and the $10 live bucket covers two months. A test recomputes this from the saved results and fails if the default drifts from $5 a month. **It was 16 before the research paper sample was added.** A signed-in user can press "Run it live" on any sample, a paper costs about seven times a contract, and 16 paper runs a day would have cost about $36 a month. The saved results themselves are free to show, and a signed-out visitor can see nothing else: running a sample live, asking a new question and uploading all need an account, so only signed-in users can spend money (demo mode is the exception, with its own limits). A live run counts against that user's daily limit and against this global cap.

**What the cap does not cover.**
- Real documents are longer than the short fictional samples. The real contracts in the evaluation cost about $0.036 each, and the research paper sample cost $0.075. The page limit (60) bounds the cost of one call, and the daily call cap bounds how often. If you see the real average cost per document (the owner dashboard shows it) rise above about $0.033, lower the cap in proportion: `calls per day = monthly budget / 30 / cost per document`.
- With a per-user limit of 10 and a global cap of 5, one person can use a whole day's allowance. For a public launch, consider setting `VERBATIM_LIMIT_DOCS_PER_DAY` to 2.
- The global cap is counted exactly in the database. The signed-out demo limiter is not (it lives in server memory), so also set a **spend limit in the Anthropic console** that matches the bucket.

**Changing it.** Set `VERBATIM_GLOBAL_DAILY_CALLS` in Vercel (Settings, then Environment Variables) and redeploy. Before raising it, check the remaining live budget in `docs/BUDGET.md`.

## 1. Vercel variables

In Vercel, open the project, then Settings, then Environment Variables. Add these for the Production environment. **Anything starting with `NEXT_PUBLIC_` is sent to every visitor's browser.** Everything else stays on the server.

| Variable | Public or server | Value |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Your Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | public | The publishable key (safe to expose; row level security protects the data). |
| `NEXT_PUBLIC_SITE_URL` | public | Your production address, for example `https://your-app.vercel.app`, with no trailing slash. |
| `SUPABASE_SECRET_KEY` | **server only** | The secret key. It bypasses row level security. Never paste it in chat, never commit it. |
| `ANTHROPIC_API_KEY` | **server only** | Your Claude API key. |
| `CRON_SECRET` | **server only** | A long random string, at least 16 characters (for example the output of `openssl rand -base64 32`). Vercel sends it with each scheduled call. Without it the deletion job refuses everyone, so files would never be deleted. |
| `VERBATIM_GLOBAL_DAILY_CALLS` and the other `VERBATIM_LIMIT_*` | server only | See "Spending settings" above. |
| `VERBATIM_RETENTION_DAYS` | server only | Days a PDF and its results are kept. Default 30. The privacy page and the upload area show this number. |
| `VERBATIM_UPLOAD_PER_IP` | server only | Optional. Uploads and PDF reads allowed per address per 10 minutes. Default 200. |
| `REVIEW_MODEL`, `REVIEW_EFFORT` | server only | Optional. Defaults are in `.env.example`. |

**Do not set these on Vercel:**
- `VERBATIM_MOCK` (it replaces Claude with a fake keyword model).
- `VERBATIM_E2E_AUTH` (the test-only login; it also refuses to run on Vercel, but do not give it the chance).
- `SUPABASE_DB_URL` (only the migration script on your own machine uses it).
- `VERBATIM_DEMO=1` unless you want a samples-only demo with no accounts.

After changing a variable, redeploy: Vercel applies variables to new deployments only.

## 2. Sign-in addresses for the production domain

Two places must know your production address, and they are different things.

1. **Google Cloud console, your OAuth client, Authorized redirect URIs:** this stays `https://<project-ref>.supabase.co/auth/v1/callback`. It is Supabase's address, not yours, and it does not change when you add a domain. If you added only `localhost` before, nothing is needed here.
2. **Supabase, Authentication, URL Configuration:**
   - **Site URL:** change it from `http://localhost:3000` to your production address.
   - **Redirect URLs:** add `https://<your-domain>/**` (keep `http://localhost:3000/**` if you still develop locally).

If you land back on the site signed out after Google, the second item is the cause. If Google shows `redirect_uri_mismatch`, the first is. Also publish the Google consent screen (see `docs/SETUP_SUPABASE.md`), or only your listed test users can sign in.

## 3. The scheduled deletion job

`vercel.json` already schedules `GET /api/cron/retention` every day at 03:17 UTC (the Hobby plan allows one run a day). Vercel calls it with `Authorization: Bearer <CRON_SECRET>`, which is why `CRON_SECRET` must be set.

To check it works after the first deploy, run this on your own machine (replace the two values; the secret goes in your shell, not in a file):

```bash
curl -s -H "Authorization: Bearer $CRON_SECRET" https://<your-domain>/api/cron/retention
```

You should get a small JSON answer such as `{"deletedDocuments":0,"deletedFiles":0,"deletedEmptyReviews":0}` (zeros are normal on day one). With no header or a wrong one you must get `401`. The job only ever reports counts, never names or text.

## 4. Make your own account the owner (admin)

The owner dashboard at `/admin` is open only to accounts with `is_admin` set. The app cannot set it for you, on purpose: only the database owner can.

1. Open your deployed site and **sign in with Google once** with the account you want as owner. This creates your profile row. Until you have signed in once, there is nothing to update.
2. In Supabase, open **SQL Editor**, then **New query**. Paste this, **replace `you@example.com` with the email of that Google account**, and press Run:

```sql
update public.profiles
set is_admin = true
where id = (
  select id from auth.users where lower(email) = lower('you@example.com')
);
```

3. Check that it worked. This must list exactly one row, with your email and `is_admin` true:

```sql
select u.email, p.is_admin
from public.profiles p
join auth.users u on u.id = p.id
where p.is_admin;
```

If step 2 says `UPDATE 0`, the email does not match an account that has signed in (check the spelling, and that you used the same Google account). If it says `UPDATE 1`, you are done: open `/admin` on the site, signed in as that account. Anyone else, signed in or not, sees the same "That page doesn't exist" page.

To take the owner role away again:

```sql
update public.profiles
set is_admin = false
where id = (select id from auth.users where lower(email) = lower('you@example.com'));
```

## 5. Pre-launch checklist

Run these in order before you share the address. Do not skip the ones that cost nothing.

**On your machine, before deploying**
- [ ] `npm run lint`, `npm run typecheck` and `npm test` all pass.
- [ ] `npm run db:rls-test` passes (it needs the project URL, the publishable key and the secret key in `.env.local`; it makes and removes its own throwaway users and never calls Claude).
- [ ] `npm run build` succeeds, then `npm run check:bundle` says "The browser bundle holds no secrets."
- [ ] `scripts/e2e-copy.sh` (the full browser suite, mock model, no API cost) passes.

**In Supabase**
- [ ] Migrations `0001`, `0002` and `0003` are applied (`npm run db:migrate`), and the `pdfs` bucket exists and is **private**.
- [ ] Sign-in with Google works, and **Site URL** and **Redirect URLs** use the production address (section 2).
- [ ] Row level security is on for every table in the Table Editor (it shows an "RLS enabled" badge).

**In Vercel**
- [ ] Every variable in section 1 is set for Production, and none of the "do not set" ones is.
- [ ] `VERBATIM_GLOBAL_DAILY_CALLS` is the value you meant (5 keeps a month near $5).
- [ ] `CRON_SECRET` is set, and the curl check in section 3 gives counts with the secret and `401` without it.

**In the Anthropic console**
- [ ] A **spend limit** is set that matches the live budget bucket. This is the only hard stop if something goes wrong, because the in-memory limiters do not span serverless instances.

**On the live site**
- [ ] Signed out: the sample review works and "Try a contract" shows saved results.
- [ ] Signed out: opening `/history`, `/settings`, `/usage` and `/admin` shows a sign-in prompt or "That page doesn't exist", never anyone's data.
- [ ] Sign in, review one small PDF, reopen it from History, ask one new question, create a share link, open the link in a private window, then revoke it and confirm the private window now shows "That page doesn't exist".
- [ ] Download your data from Settings and open the zip.
- [ ] You can open `/admin` (section 4), and a second Google account cannot.
- [ ] Delete a test account from Settings and confirm it can sign in again as a brand new, empty account.
- [ ] The privacy page shows the retention period you set.

## 6. Optional: a samples-only public demo (no accounts)

If you want a public copy that anyone can try without signing in, and that cannot be used to run up your bill, set `VERBATIM_DEMO=1` (and your `ANTHROPIC_API_KEY`) on the host. In demo mode:

- Only the two sample documents can be reviewed. The server refuses uploads, and a sample is chosen by name from a fixed list, never by path.
- Each visitor (by IP address) gets a few reviews per hour, and all visitors together get a daily cap. The defaults are 6 per hour and 100 per day. Change them with `VERBATIM_RATE_PER_IP`, `VERBATIM_RATE_WINDOW_MIN` and `VERBATIM_DAILY_CAP` (see `.env.example`).
- A banner says it is a demo, and the upload area shows a short note instead of a drop zone.

The limits are counted in server memory. On serverless hosting every instance keeps its own counters and a restart resets them, so treat them as a guard rail, not a hard cap, and also set a spend limit in the Anthropic console. The visitor's address comes from the `x-forwarded-for` header, which can be trusted when the host sets it (as Vercel does). The full site with accounts, described in sections 1 to 5, does not need demo mode.

