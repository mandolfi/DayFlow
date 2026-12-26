# Product Requirements Document (PRD): DayFlow v2.0

> Repository copy: personal names and personal data have been genericized
> (user/partner, Child 1/Child 2). No personal data ships in this repo.

| Metadata | Details |
| :--- | :--- |
| **Product Name** | DayFlow v2.0 |
| **Document Version** | 2.0.0 |
| **Status** | Ready for Implementation / Deployment |
| **Platform** | Web Application (Responsive Desktop & Mobile) |
| **Tech Stack** | Next.js 15 (App Router), TypeScript, Tailwind CSS, Supabase (Auth + Postgres + RLS), SheetJS (`xlsx`), Vercel |
| **Supported Languages** | English (`en` - Default), Italian (`it`), German (`de`) |

---

## 1. Executive Summary & Vision

**DayFlow v2.0** is a multi-user personal life-and-work dashboard that unifies daily time tracking, HRWorks reconciliation, family & school-closure coordination, multi-year holiday balance management, habit tracking, gratitude journaling, and daily reflections.

It replaces a complex multi-tab Excel workbook (`time plan.xlsx`) with a fast, mobile-friendly web application while preserving **full bi-directional `.xlsx` synchronization** and an **Excel-style `Raw` Grid View**. Every user’s data is strictly isolated in Postgres via **Supabase Auth (Google OAuth + Email/Password)** and **Row Level Security (RLS)**.

---

## 2. Goals & Success Metrics

### Product Goals
1. **Eliminate Manual Spreadsheet Friction:** Provide fast daily entry (4 time slots, one-click family/leave toggles) and inline editing in the `Raw` Grid View with real-time formula recalculation.
2. **Prevent Childcare Coverage Gaps:** Automatically highlight `Uncovered / Scoperto` days whenever a school/hort closure overlaps with a working day without parent leave or sick-day coverage.
3. **Ensure Accurate Time Reconciliation:** Continuously compare calculated daily/monthly hours against `In HRWorks` values (`Diff`).
4. **Preserve Historical Continuity:** Maintain accurate holiday balances across years and import/export `time plan.xlsx` with zero data loss.
5. **Real Multi-User Security:** Replace local-only storage with verified Google OAuth and email/password authentication backed by database-level RLS isolation.

### Success Metrics (KPIs)
* **Daily Logging Time:** < 30 seconds per day to log 4 time slots, family flags, habits, and mood.
* **Excel Sync Reliability:** 100% lossless round-trip of dates, 4 time slots, HRWorks hours, family flags, and holiday counts.
* **Security Isolation:** 0 cross-user data leaks (verified via Supabase RLS policies: `auth.uid() = user_id`).
* **Cross-Device Usability:** Smooth rendering and editing on both desktop (Grid View) and mobile (Daily View).

---

## 3. Target Users & Personas

* **Primary Persona — Working Parent:** Needs to log up to 4 fragmented work blocks per day, reconcile hours with HRWorks, coordinate school/hort closures with a partner, track holiday carry-over across years, and maintain daily mindfulness habits & journaling.
* **Secondary Persona — Partner / Additional Users (partner or independent users):** Logs in securely with their own Google account or email/password to track their own schedule, leaves, habits, and journal in an isolated workspace.

---

## 4. Functional Requirements

### 4.1 Authentication & Multi-User Isolation
* **Google OAuth 2.0:** Real login via Supabase Auth (`signInWithOAuth`) redirecting through `/auth/callback` (`exchangeCodeForSession`).
* **Email & Password:** Standard registration (`signUp`) and sign-in (`signInWithPassword`) with inline validation and error feedback.
* **Session Management:** Server-side cookie refresh via Next.js `middleware.ts` (`@supabase/ssr`).
* **Sign Out:** Clears session and local UI state immediately.
* **Database Isolation:** All reads/writes are enforced by Postgres RLS (`auth.uid() = user_id`).

### 4.2 Internationalization (i18n) & Theme
* **Languages:** Instant switching between **English (`en`, default)**, **Italian (`it`)**, and **German (`de`)**.
* **Scope:** All navigation tabs, form labels, column headers, tooltips, and status badges are translated dynamically.
* **Responsive Design:** Light/Dark mode friendly styling with sticky headers on desktop Grid View and touch-friendly controls on mobile.

### 4.3 Daily View (Time Tracker, Leaves & Journaling)
* **Date Navigation:** Date picker, previous/next day buttons, and quick **Today** jump.
* **4 Daily Time Slots:**
  1. `Morning` (`start` – `end`)
  2. `Midday / Aft 1` (`start` – `end`)
  3. `Afternoon 2` (`start` – `end`)
  4. `Evening` (`start` – `end`)
* **Automatic Calculations:**
  * `Total` worked time in both `HH:MM` and decimal hours.
  * `Expected` hours (default `8.0h` on working days when `user_vac === 0`, otherwise `0.0h`).
  * `Extra` hours (`Total - Expected`).
  * `In HRWorks` manual numeric input and `Diff` (`In HRWorks - Total`).
* **Family & Leave Coordination:**
  * `Working Day` toggle (auto-defaults to `false` on weekends).
  * `My Vac` (`0`, `0.5`, `1`) and `Partner Vac` (`0`, `0.5`, `1`).
  * Closure flags: child school/hort closure flags (Child 1, Child 2).
  * Sick-day tracking: user/partner sick days per child.
  * **Automatic `Uncovered / Scoperto` Detection:** Triggered when `working === true` AND any school/hort is closed AND neither parent has vacation nor sick leave logged.
* **Work Description:** Free-text note synced to the `Raw` Excel sheet.
* **Well-Being & Journaling:**
  * **Happiness Level:** 1–5 visual scale.
  * **Habits (8 predefined defaults):** `Semi Veg`, `Complete Veg`, `Read 30 min`, `No cell before 08 AM`, `No cell after 9 PM`, `Meditation 5 mins`, `10K steps`, `Chess game`.
  * **Gratitude Journaling:** 3 structured daily inputs.
  * **Daily Journal:** Free-form reflection text area.
* **Persistence:** Manual **Save Day** (plus optional autosave) performing an idempotent `upsert` on `(user_id, entry_date)`.

### 4.4 Raw Grid View (Excel Mirror)
* Mirrors the first sheet (`Raw`) of `time plan.xlsx`.
* **Columns:** Open (`↗`), Date, DOW, Week (`KW`), Work, My Vac, Partner Vac, Child 1/2 closures, Sick M/L, **Uncovered**, Slot 1, Slot 2, Slot 3, Slot 4, Description/Note, In Time (`HH:MM`), In Num, Extra, HRWorks, Diff.
* **Usability Features:**
  * Sticky header row and sticky Date column for effortless horizontal/vertical scrolling.
  * Inline editing with instant recalculation of totals, extra hours, diff, and `Uncovered` status.
  * Filtering toolbar (Year, Month / All Year, All / Working / Holidays / Uncovered, text search).
  * Summary totals footer row.
  * One-click jump (`↗`) to open any row inside the Daily View.

### 4.5 Holidays & Stats
* Multi-year table matching the Excel `Holidays Count` tab.
* Columns: `Year`, `Entitled`, `From Prev Year` (carry-over), `Total Entitled`, `Days Taken`, `Sick (Child 1)`, `Extra Comp`, `Remaining`.
* Balances are per-user data in Supabase; no personal baseline is shipped in the repository.

### 4.6 Excel `.xlsx` Synchronization
* **Import (`time plan.xlsx`):**
  * Client-side parsing using SheetJS (`xlsx`).
  * Reads the `Raw` sheet, normalizes Excel serial dates and string dates to `YYYY-MM-DD`, maps all 4/3 slots, family flags, descriptions, and HRWorks hours.
  * Batch `upsert` (250 rows per chunk) into Supabase `day_entries` scoped to the authenticated user.
* **Export (`.xlsx`):**
  * Generates a downloadable workbook containing `Raw` and `Holidays Count` sheets (extensible to `Habits` and `Journal`), sorted chronologically.

---

## 5. Data Architecture (Supabase Postgres)

### Table: `public.day_entries`
* `id` (`uuid`, PK)
* `user_id` (`uuid`, FK → `auth.users.id`, `on delete cascade`)
* `entry_date` (`date`, unique with `user_id`)
* `working` (`boolean`), `user_vac` (`numeric`), `partner_vac` (`numeric`)
* `child1_school_closed` (`boolean`), `child2_hort_closed` (`boolean`), `child2_school_closed` (`boolean`)
* `user_sick_child1`, `partner_sick_child1`, `user_sick_child2`, `partner_sick_child2` (`numeric`)
* `slots` (`jsonb`: array of 4 `{ start, end }` objects)
* `hrworks_hours` (`numeric`, nullable)
* `description` (`text`), `happiness` (`smallint` 1–5), `gratitude` (`text[]`), `journal` (`text`), `habits` (`jsonb`)
* `updated_at` (`timestamptz`)

### Table: `public.holidays_balance`
* `id` (`uuid`, PK)
* `user_id` (`uuid`, FK → `auth.users.id`, `on delete cascade`)
* `year` (`integer`, unique with `user_id`)
* `entitled`, `from_prev_year`, `days_taken`, `sick_child1`, `extra_comp` (`numeric`)

### Security Policy (RLS)
Both tables enforce:
```sql
using (auth.uid() = user_id)
with check (auth.uid() = user_id)
```

---

## 6. Non-Functional Requirements

* **Security:** Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are exposed to the client. No `service_role` key is ever bundled in frontend code.
* **Performance:** Grid View renders monthly/yearly subsets smoothly; Excel import chunks requests in batches of 250 rows to avoid payload timeouts.
* **Reliability:** Idempotent `upsert` on `(user_id, entry_date)` prevents duplicate rows during repeated imports or edits.
* **Accessibility & UX:** Clear visual contrast for `Uncovered` warnings, active weekend shading, and mobile-responsive layouts.

---

## 7. Deployment & Setup Checklist

1. **Supabase:** Create project and run `supabase/schema.sql` in SQL Editor.
2. **Google Cloud Console:** Create OAuth 2.0 Web Client ID; add `https://<project-ref>.supabase.co/auth/v1/callback` to Authorized Redirect URIs.
3. **Supabase Auth:** Enable Google provider with Client ID & Secret; configure Site URL and Redirect URLs (`http://localhost:3000/**` and `https://<app>.vercel.app/**`).
4. **GitHub & Vercel:** Push the Next.js codebase (`dayflow-nextjs.zip`) to GitHub, connect to Vercel, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and deploy.
5. **Initial Data Load:** Log in with Google and upload `time plan.xlsx` in the **Excel Sync** tab.

---

## 8. Out of Scope (Future Roadmap / v2.1+)
* Automated two-way Google Sheets API sync without manual `.xlsx` upload.
* Live timer (start/stop stopwatch) feeding directly into the active time slot.
* Custom user-defined habit manager (add/remove/reorder habits in Postgres).
* Weekly/monthly email digest or push reminders for uncovered childcare days.