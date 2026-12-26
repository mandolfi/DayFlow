# Product Requirements Document (PRD): DayFlow v2.1

> Repository copy: personal names and personal data have been genericized
> (user/partner, Child 1/Child 2). No personal data ships in this repo.
> Family names entered in Settings live only in the user's Supabase rows.

| Metadata | Details |
| :--- | :--- |
| **Product Name** | DayFlow |
| **Document Version** | 2.1.0 (updated 2026-12-26) |
| **Status** | Live in production — https://dayflow-prop-tech7.vercel.app |
| **Platform** | Web Application (responsive, mobile-first header) |
| **Tech Stack** | Next.js 15 (App Router), TypeScript, Tailwind CSS, Supabase (Auth + Postgres + RLS), SheetJS (`xlsx`), OpenHolidays API, Vercel |
| **Supported Languages** | English (`en` - Default), Italian (`it`), German (`de`) |
| **Repository** | `mandolfi/DayFlow` (public, sanitized: no personal data) |

### Changelog v2.0 → v2.1 (2026-12-26)
- **Statistics dashboard** as the default post-login screen (hours, overtime,
  regular hours, monthly chart, per-year table, last 12 weeks), with the exact
  Excel "extra" formula and overnight slots counted.
- **Marketing landing page** before login (EN/IT/DE) to attract customers;
  production is public, data stays behind Supabase Auth + RLS.
- **Settings area**: partner/child names, child birth date (age computed),
  school/year attending, school country + region, automatic school-holiday
  import (Germany/Italy), vacation entitlement.
- **Vacation blocks, mood statistics, habit regularity** in Statistics.
- **Mobile-first header**: gradient bar + 6-tab segmented navigation, no
  wrapping on phones.
- Schema hardening: explicit `GRANT`s for the `authenticated` role,
  idempotent policies, new `user_settings` table, paginated reads beyond the
  PostgREST 1,000-row cap.

---

## 1. Executive Summary & Vision

**DayFlow** is a multi-user personal life-and-work dashboard that unifies
daily time tracking, overtime balance, HRWorks reconciliation, family &
school-closure coordination, multi-year holiday balances, habit tracking,
mood/gratitude journaling, and statistics — with a public landing page that
sells the product to new customers.

It replaces a complex multi-tab Excel workbook (`time plan.xlsx`) with a
fast, mobile-friendly web application while preserving **bi-directional
`.xlsx` synchronization**, an **Excel-style `Raw` Grid View**, and the exact
calculation rules of the original spreadsheet. Every user's data is strictly
isolated in Postgres via **Supabase Auth (Google OAuth + Email/Password)**
and **Row Level Security (RLS)**.

## 2. Goals & Success Metrics

### Product Goals
1. **Eliminate spreadsheet friction:** fast daily entry (4 time slots,
   one-click family/leave toggles), inline Grid editing, instant recalculation.
2. **Make overtime visible:** hours worked, extra/overtime and regular hours
   per week, month and year — the numbers the Excel pivot used to show,
   always up to date.
3. **Prevent childcare coverage gaps:** highlight `Uncovered / Scoperto`
   days when a school/hort closure overlaps a working day without parent
   leave or sick-day coverage; import official school calendars per region
   instead of typing closures by hand.
4. **Accurate reconciliation:** compare calculated hours against
   `In HRWorks` values (`Diff`) per day and in aggregate.
5. **Preserve historical continuity:** lossless Excel import/export across
   decades of rows; holiday balances and vacation blocks across years.
6. **Well-being insight:** mood trends and habit regularity, not just logging.
7. **Acquire customers:** a pre-login landing page that explains the value
   in 10 seconds and converts to Google/email sign-up.
8. **Real multi-user security:** database-level RLS isolation; personal data
   never in the repository.

### Success Metrics (KPIs)
* **Daily logging time:** < 30 seconds per day.
* **Excel sync reliability:** 100% lossless round-trip of dates, slots,
  HRWorks hours, family flags, holiday counts.
* **Calculation fidelity:** yearly totals match the original Excel pivot
  exactly (verified 2016–2018 to the decimal on the reference workbook).
* **Security isolation:** 0 cross-user data leaks (RLS `auth.uid() = user_id`).
* **Mobile usability:** full navigation and daily logging on a phone without
  horizontal scrolling or wrapped menus.

## 3. Target Users & Personas

* **Primary — Working parent:** logs up to 4 fragmented work blocks a day,
  reconciles HRWorks, coordinates school/hort closures with a partner,
  tracks holiday carry-over, habits and mood.
* **Secondary — Partner / independent users:** own isolated workspace.
* **Prospective customers:** spreadsheet time-trackers evaluating DayFlow
  from the landing page; they must understand the product before sign-up.

## 4. Functional Requirements

### 4.1 Public Landing Page (pre-login)
* Hero with value proposition, gradient visual identity matching the app.
* Example dashboard preview with **generic demo numbers** (never real data).
* Four feature blocks: overtime always up to date; family-aware planning;
  Excel in/out; one-minute journal.
* "Three steps" onboarding: sign in → import Excel → see your numbers.
* Login (Google + email/password) embedded on the page; EN/IT/DE switcher.
* Production deployment must be publicly reachable (no platform SSO wall);
  preview deployments may stay protected.

### 4.2 Authentication & Multi-User Isolation
* Google OAuth via Supabase Auth (`/auth/callback`, `exchangeCodeForSession`).
* Email/password sign-up and sign-in with inline errors.
* Session refresh via Next.js middleware (`@supabase/ssr`); sign-out clears
  session and local state.
* All reads/writes enforced by RLS (`auth.uid() = user_id`).

### 4.3 Navigation & Layout
* Six sections: **Statistics, Daily, Grid, Holidays, Excel, Settings**.
* Mobile-first sticky header: logo + language + logout on row 1; full-width
  6-column segmented nav (icon + short label) on row 2; active tab as a
  white pill; **no wrapping at any width**.
* Statistics is the default tab after login.

### 4.4 Daily View (Time Tracker, Leaves & Journaling)
* Date navigation: picker, previous/next, Today.
* 4 time slots (Morning, Midday/Aft 1, Afternoon 2, Evening).
  **Overnight slots count** (e.g. 22:00 → 01:00 = 3h), as in Excel.
* Calculations:
  * `Total` in `HH:MM` and decimal hours.
  * `Extra` uses the **exact Excel formula**:
    `IF(AND(hours<>0, working=1, vac<>1), hours - 8*(working - vac), hours)`
    — no hours logged → extra 0; half vacation → 4h expected; full
    vacation → extra = hours. `Regular = Total - Extra`.
  * `In HRWorks` input and `Diff` (`HRWorks - Total`).
* Family & leave: working-day toggle; user/partner vacation (0/0.5/1);
  child school/hort closure flags; user/partner sick-child days;
  automatic `Uncovered / Scoperto` detection.
* Labels use the names from Settings when present (e.g. "<Child> · School
  Closed"), generic labels otherwise.
* Description, happiness 1–5, 8 predefined habits, 3 gratitudes, journal.
* Idempotent upsert on `(user_id, entry_date)`.

### 4.5 Statistics Dashboard
* Year selector (years with data); KPI cards: hours worked, overtime,
  regular hours, avg/week, vacation days taken, days logged, uncovered
  days, HRWorks diff.
* This week / this month / year-to-date cards (hours + extra, vacation,
  sick-child days, avg happiness).
* Monthly bar chart (total with extra overlay) and per-month extra.
* Per-year table (total/extra/regular/vacation), click to select year.
* Last 12 ISO weeks with hours and extra.
* **Vacation blocks:** consecutive vacation periods (weekends bridged),
  calendar days + vacation days, longest block, next block.
* **Mood:** yearly average and days logged, last 30 days vs previous 30
  with trend arrow, monthly average chart, 1–5 distribution, average by
  weekday.
* **Habit regularity:** per habit % of days done (last 30 / 90 / year),
  current streak (today not yet logged does not break it), best streak.

### 4.6 Raw Grid View (Excel Mirror)
* Mirrors the `Raw` sheet: date, DOW, KW, working, vacations, closures,
  sick days, uncovered, 4 slots, description, In Time, In Num, Extra,
  HRWorks, Diff.
* Sticky header + date column, weekend shading, inline editing with instant
  recalculation, year/month/status/search filters, summary totals,
  jump-to-Daily per row.
* **Reads are paginated** (`.range()` pages of 1,000) so multi-decade
  histories load completely; PostgREST caps single responses at 1,000 rows.

### 4.7 Holidays
* Multi-year table matching `Holidays Count`: entitled, from previous year,
  total entitled, days taken, sick (Child 1), extra comp, remaining.
* Entitlement and carry-over are set in Settings and synced here for the
  current year. Balances are per-user Supabase data; no baseline in repo.

### 4.8 Settings
* **Family:** partner name; per child (×2): name, date of birth (age
  computed and shown), school / year attending.
* **School calendar import:** country (Germany/Italy) and region (German
  Länder / Italian regioni, listed from the OpenHolidays API). One click
  fetches official school holidays for the current and next year with a
  period preview; applying marks Mon–Fri closure days for that child,
  preserving all other data on those days.
  * Germany: full regional school calendars from OpenHolidays (verified,
    e.g. Bayern 2027: 8 periods).
  * Italy: regional school breaks are not yet in the open API; the app
    imports national public holidays instead and shows an explicit note.
    Regional breaks are added manually in the Grid until a data source
    exists.
* **Vacation entitlement:** days per year + carry-over, synced to
  `holidays_balance`.
* Persistence: `user_settings` table (JSONB, RLS); localStorage fallback
  with a clear message if the table has not been created yet.

### 4.9 Excel `.xlsx` Synchronization
* Import: client-side SheetJS; detects the real header row (title row 1,
  headers row 2 in the reference workbook); converts Excel serial dates and
  time fractions; maps slots, family flags (legacy columns read **by
  position**, so no personal header names live in code), sick days,
  description, HRWorks; batch upsert 250 rows/chunk; reports imported count
  or the exact stopping error.
* Export: `Raw` + `Holidays Count` sheets, chronological, lossless
  re-import (including Slot 4, sickness, happiness, gratitude, journal,
  habits).
* The user's workbook is never committed to the repository.

## 5. Data Architecture (Supabase Postgres)

### `public.day_entries`
`id`, `user_id` (FK auth.users, cascade), `entry_date` (unique with user),
`working`, `user_vac`, `partner_vac`, `child1_school_closed`,
`child2_hort_closed`, `child2_school_closed`, `user_sick_child1/2`,
`partner_sick_child1/2`, `slots` (jsonb, 4 × {start,end}), `hrworks_hours`,
`description`, `happiness` (1–5), `gratitude` (text[]), `journal`,
`habits` (jsonb), `updated_at`.

### `public.holidays_balance`
`id`, `user_id`, `year` (unique with user), `entitled`, `from_prev_year`,
`days_taken`, `sick_child1`, `extra_comp`.

### `public.user_settings`
`user_id` (PK, FK auth.users, cascade), `settings` (jsonb: partner/child
names, birth dates, school info, country/region, vacation entitlement),
`updated_at`. JSON so new settings need no migration.

### Security
* RLS on every table: `using (auth.uid() = user_id) with check (auth.uid() = user_id)`.
* **Explicit grants** (`grant select, insert, update, delete ... to
  authenticated`): new Supabase projects do not add them automatically;
  without them PostgREST returns "permission denied" despite RLS.
* Policies are idempotent (`drop policy if exists` before create) so
  `supabase/schema.sql` can be re-run safely — in the **correct** project.
* Only the publishable/anon key reaches the client; never `service_role`,
  database password, or OAuth secrets in chat, code, or memory.

## 6. Non-Functional Requirements
* **Privacy by construction:** repository contains no personal names, data
  files, or baselines; verified by grep before every push. Names exist only
  in the user's own Supabase rows.
* **Performance:** paginated reads; import chunks of 250; statistics computed
  client-side from loaded entries (a few thousand rows).
* **Reliability:** idempotent upserts everywhere; exact error messages
  surfaced to the user instead of silent failures.
* **External data:** OpenHolidays API (free, no key, CORS-open) for
  subdivisions and school/public holidays; failures shown, never faked.
* **Deployment discipline:** one batch = one branch = one PR = one merge =
  one production deployment, verified READY and HTTP 200 before reporting.

## 7. Deployment & Setup Checklist
1. Supabase: create project; run `supabase/schema.sql` in the SQL Editor of
   **that** project (check the project ref in the dashboard URL).
2. Google Cloud: OAuth Web client; redirect URI
   `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Supabase Auth: enable Google; Site URL = production URL; redirect URLs
   include production `/**` (localhost optional, local dev only).
4. Vercel: connect repo, set `NEXT_PUBLIC_SUPABASE_URL` (no `/rest/v1/`
   suffix) and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable key),
   production + preview; deployment protection **preview only** so the
   landing page is public.
5. Log in, import `time plan.xlsx` (Excel tab), verify row count and the
   current year in Grid/Statistics.
6. Settings: fill family, region, vacation entitlement; import school
   calendars.

## 8. Known Limitations
* Italy regional school breaks: no open API source yet (national holidays
  imported, note shown).
* Holiday balances are not imported from the Excel `Holidays Count` sheet
  yet (Raw only); entitlement is set in Settings.
* No dark-mode toggle; some Grid/Excel headers and habit names stay English.
* No inline time-slot editing in Grid (edit in Daily via ↗).
* `xlsx` 0.18.5 has known vulnerabilities without an npm fix; evaluate the
  official SheetJS distribution.
* Landing renders after the auth check (brief "Loading…").

## 9. Out of Scope / Roadmap
* Google Sheets two-way sync; live start/stop timer.
* Custom habit manager (add/remove/reorder per user).
* Import of `Holidays Count` balances from Excel.
* Italian regional school-calendar data source (scraped/official dataset).
* Email/push reminders for uncovered days; weekly digest.
* Pricing/billing if DayFlow becomes a paid product; custom domain.
