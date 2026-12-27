# DayFlow v2.0 (Next.js App Router + Supabase + Vercel)

Personal time tracking (4 daily slots), HRWorks reconciliation, family & school closure tracking, multi-year holiday balances, Excel `.xlsx` sync, habits, happiness level, gratitude, and daily journaling.

Multi-language UI: **English (default)**, **Italian**, and **German**.
Authentication: **Real Google OAuth** + **Email/Password** via Supabase Auth with **Row Level Security (RLS)**.

Product requirements: [`docs/PRD.md`](docs/PRD.md) (official DayFlow v2.0 PRD). Implementation status vs PRD: [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md).
Without the Supabase environment variables, the deployed app shows a setup screen instead of failing.

## 1. Create Supabase Project & Database Schema
1. Create a new project on [Supabase](https://supabase.com).
2. Open the **SQL Editor** and run `supabase/schema.sql`.
3. This creates `day_entries` and `holidays_balance` with strict RLS (`auth.uid() = user_id`).

## 2. Configure Google OAuth
1. In [Google Cloud Console](https://console.cloud.google.com), create an **OAuth 2.0 Client ID** (*Web application*).
2. Add Authorized JavaScript origins:
   - `http://localhost:3000`
   - `https://YOUR-APP.vercel.app`
3. Add Authorized redirect URI:
   - `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`
4. In Supabase Dashboard -> **Authentication -> Providers -> Google**, enable it and paste the Client ID & Secret.
5. Under **Authentication -> URL Configuration**, add `http://localhost:3000/**` and `https://YOUR-APP.vercel.app/**`.

## 3. Run Locally
```bash
npm install
cp .env.example .env.local
# Fill NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev
```

## 4. Deploy to GitHub & Vercel
1. Push this folder to a new GitHub repository.
2. Import the repository in [Vercel](https://vercel.com).
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel Environment Variables.
4. Click **Deploy**.

## Upgrading an existing installation

Run `supabase/schema.sql` again in the SQL Editor (it is safe to repeat): it adds the
`delete_own_account` function behind **Settings → Delete account**.

To show the operator on `/privacy` and to publish `/impressum`, set
`NEXT_PUBLIC_LEGAL_NAME`, `NEXT_PUBLIC_LEGAL_ADDRESS` and `NEXT_PUBLIC_LEGAL_EMAIL`
in Vercel and redeploy. Have the privacy text checked before inviting users.

## Checks

```bash
npm test
npm run lint
npm run build
```
