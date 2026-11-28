# Setting up Supabase and Google sign-in

A step-by-step guide to follow in a browser. The dashboards change their labels now and then, so where a name is a guess it says "check the current dashboard". It takes about 30 minutes. Nothing here costs money.

When you finish, tell me and paste nothing secret into the chat. I only need to know the steps are done. The secret values stay in your `.env.local`.

You will end up with these values:

| Value | Where you get it | Goes in `.env.local` as | Public or secret |
| --- | --- | --- | --- |
| Project URL | Supabase | `NEXT_PUBLIC_SUPABASE_URL` | public |
| Publishable key (`sb_publishable_...`) | Supabase | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | public |
| Secret key (`sb_secret_...`) | Supabase | `SUPABASE_SECRET_KEY` | **secret** |
| Database connection string | Supabase | `SUPABASE_DB_URL` | **secret**, your machine only |
| Google client ID and secret | Google Cloud | pasted into Supabase, **not** into `.env.local` | secret |

## 1. Create the Supabase project

1. Go to https://supabase.com/dashboard and sign in (GitHub or email).
2. Click **New project**. Pick your organization (a personal one is created for you).
3. Fill in:
   - **Name:** `verbatim`
   - **Database password:** click **Generate a password** and **save it in a password manager**. You need it in step 3.
   - **Region:** the one closest to you and to where you will deploy (for Vercel in the US, a US East or West region).
   - **Plan:** Free.
4. If the form (or **Project Settings > Data API**, check the current dashboard) offers these two options, the recommended settings are:
   - **Enable RLS on new tables automatically:** ON
   - **Grant API access to new tables automatically:** OFF

   Both are fine for this app. The migrations grant access to each table explicitly and enable security on each table themselves, so they work either way.
5. Click **Create new project** and wait a couple of minutes until the dashboard says the project is ready.

## 2. Find the project URL and the keys

1. In the project, click **Connect** in the top bar (check the current dashboard: it may also be under **Project Settings**). The **Framework** tab with Next.js shows the **Project URL** and the **publishable key**.
2. Open **Project Settings > API Keys** (check the current dashboard for the exact name).
3. On the tab named **Publishable and secret API keys**:
   - If you see a **Create new API keys** button, click it. Older projects do not have the new keys until you do.
   - Copy the **Publishable key** (starts with `sb_publishable_`).
   - Reveal and copy the **Secret key** (starts with `sb_secret_`).
4. **Do not use the "Legacy API keys" tab** (`anon` and `service_role`). They still work until the end of 2026, but this app uses the new ones.
5. The secret key bypasses all database security. Never put it in a file that is committed, in a screenshot, in a chat, or in a variable that starts with `NEXT_PUBLIC_`. If it ever leaks, go back to this page and create a new one and delete the old one.

## 3. Find the database connection string

This is only used by the script on your own machine that applies the database migrations (the SQL files in `supabase/migrations/`).

1. Click **Connect** again and open the **Connection string** (or **ORM**) area. Check the current dashboard.
2. Choose the **Session pooler** string (it works from home networks that do not support IPv6). It looks like `postgresql://postgres.<project-ref>:[YOUR-PASSWORD]@aws-0-<region>.pooler.supabase.com:5432/postgres`.
3. Replace `[YOUR-PASSWORD]` with the database password from step 1. If the password has special characters, they may need URL encoding. A generated password normally does not.
4. This goes into `.env.local` as `SUPABASE_DB_URL`. It never goes into Vercel.

## 4. Create the Google OAuth client

You need a Google account. This is free and needs no billing details.

1. Go to https://console.cloud.google.com and sign in.
2. At the top, open the project picker and click **New project**. Name it `Verbatim`. Click **Create**, then select it.
3. Open the menu (top left) and go to **Google Auth Platform** (check the current console: older guides call this **APIs & Services > OAuth consent screen**). If it says it is not configured, click **Get started**.
4. **App information:** App name `Verbatim`. User support email: your email. Click **Next**.
5. **Audience:** choose **External** (this allows anyone with a Google account). Click **Next**.
6. **Contact information:** your email. Click **Next**, agree to the policy, and click **Create**.
7. **Scopes (Data Access):** open **Data Access** and click **Add or remove scopes**. Choose only these three and nothing else:
   - `openid`
   - `.../auth/userinfo.email`
   - `.../auth/userinfo.profile`

   They are the basic, non-sensitive scopes. Keeping to them is what lets you publish without a Google review. Click **Update** and then **Save**.
8. **Create the client:** open **Clients** and click **Create client**.
   - **Application type:** Web application
   - **Name:** `Verbatim web`
   - **Authorized JavaScript origins:** add `http://localhost:3000`. Later, add your Vercel address, for example `https://verbatim.vercel.app` (no trailing slash).
   - **Authorized redirect URIs:** add exactly `https://<project-ref>.supabase.co/auth/v1/callback`, where `<project-ref>` is your Supabase project's reference (the part before `.supabase.co` in your Project URL). You can also copy it from Supabase, in step 5 below, where it is shown as **Callback URL (for OAuth)**.
   - Click **Create**.
9. Copy the **Client ID** and the **Client secret**. (Check the current console: the secret may only be fully shown once, so copy it now. You can create a new one later if you lose it.)

Important: the redirect URI you give Google is **Supabase's** callback, not your app's page. Your app's own return address goes into Supabase (step 6).

## 5. Turn on Google in Supabase

1. In Supabase, open **Authentication** in the left menu, then **Sign In / Providers** (check the current dashboard: it may be called **Providers**).
2. Find **Google** and open it. Switch **Enable Sign in with Google** on.
3. Paste the **Client ID** and **Client secret** from Google.
4. Leave **Skip nonce checks** off.
5. Note the **Callback URL (for OAuth)** shown there. It must match the redirect URI you gave Google in step 4.8.
6. Click **Save**.

## 6. Tell Supabase where your app lives

1. In Supabase, go to **Authentication > URL Configuration**.
2. **Site URL:** `http://localhost:3000` for now. After you deploy, change it to your production address.
3. **Redirect URLs:** add `http://localhost:3000/**` and, once you have it, `https://<your-vercel-domain>/**`. Only addresses on this list can receive a sign-in.

## 7. Put the values in `.env.local`

Open `.env.local` in the project and add (the file is never committed):

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
SUPABASE_DB_URL=postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Keep `VERBATIM_MOCK=1` and an empty `ANTHROPIC_API_KEY` while developing. Reviews of uploaded documents use the mock model until you say otherwise.

## 8. Vercel (do this at deploy time, in Phase 11)

You can skip this now. When you deploy:

1. In Vercel, open the project, then **Settings > Environment Variables**.
2. Add the variables from `.env.example`. Anything starting with `NEXT_PUBLIC_` is sent to every visitor's browser, so only the URL, the publishable key and the site URL are public. `SUPABASE_SECRET_KEY`, `ANTHROPIC_API_KEY` and `CRON_SECRET` are secret: add them for **Production** (and Preview if you want previews to work), and use the option to mark them as sensitive if the dashboard offers it.
3. `SUPABASE_DB_URL` is not needed on Vercel.
4. Add the production address to Google (step 4.8, JavaScript origins) and to Supabase (step 6).

## 9. Publish the Google consent screen

While the consent screen is in **Testing** status, only Google accounts you list as test users can sign in (up to 100), and their sign-ins expire after about a week. To let anyone sign in:

1. In the Google console, open **Google Auth Platform > Audience**.
2. Under **Publishing status**, click **Publish app** and confirm. The status becomes **In production**.
3. Because the app only asks for `openid`, email and profile, Google normally does not require a security review, and people do not see an "unverified app" warning. Check the current console, because Google may still ask you for:
   - a **home page** and **privacy policy** link. The app will have a `/privacy` page once it is deployed. Until then you can leave these blank if the console lets you.
   - a verified **authorized domain** if you fill in those links. Some shared hosting domains (such as `vercel.app`) cannot be verified as an authorized domain. If Google insists, the options are to leave the links blank, or to use a domain of your own.
   - **brand verification**, only if you add a logo. Skip the logo.
4. After publishing, sign in with a Google account that is not on your test list to check it works.

## 10. Optional: a second project for tests

The end-to-end tests create and delete throwaway users (their emails start with `e2e-`). To keep that away from your real users, you can create a second free Supabase project named `verbatim-test`, repeat steps 1 to 3 for it, and I will use its values only for tests. This is optional. If you skip it, tests use the same project and clean up after themselves.

## When you are done

Tell me: "Supabase and Google are set up" (and whether you made the second test project). Then I will:

1. check that the three values in `.env.local` reach your project,
2. run the migrations,
3. run the two-user row security test,

and carry on with sign-in and the rest of the phases.

## If something goes wrong

- **"redirect_uri_mismatch" from Google:** the redirect URI in Google must be exactly the Supabase callback from step 5.5.
- **You land back on the app signed out:** the app address is not in Supabase's **Redirect URLs** (step 6).
- **"Access blocked: this app's request is invalid":** the consent screen is not finished, or the scopes include something other than the three above.
- **Only you can sign in:** the consent screen is still in Testing (step 9).
