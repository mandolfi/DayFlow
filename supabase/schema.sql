-- DayFlow v2.0 - Supabase Schema with Row Level Security (RLS)
-- Execute this in Supabase SQL Editor.

create table if not exists public.day_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_date date not null,
  working boolean not null default true,
  user_vac numeric(3,1) not null default 0,
  partner_vac numeric(3,1) not null default 0,
  child1_school_closed boolean not null default false,
  child2_hort_closed boolean not null default false,
  child2_school_closed boolean not null default false,
  user_sick_child1 numeric(3,1) not null default 0,
  partner_sick_child1 numeric(3,1) not null default 0,
  user_sick_child2 numeric(3,1) not null default 0,
  partner_sick_child2 numeric(3,1) not null default 0,
  slots jsonb not null default '[{"start":"","end":""},{"start":"","end":""},{"start":"","end":""},{"start":"","end":""}]'::jsonb,
  hrworks_hours numeric(6,2),
  description text not null default '',
  happiness smallint check (happiness between 1 and 5),
  gratitude text[] not null default '{}',
  journal text not null default '',
  habits jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (user_id, entry_date)
);

alter table public.day_entries enable row level security;

drop policy if exists "Users manage own day_entries" on public.day_entries;
create policy "Users manage own day_entries"
  on public.day_entries
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.holidays_balance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  year integer not null,
  entitled numeric(5,1) not null default 32,
  from_prev_year numeric(5,1) not null default 0,
  days_taken numeric(5,1) not null default 0,
  sick_child1 numeric(5,1) not null default 0,
  extra_comp numeric(5,1) not null default 0,
  unique (user_id, year)
);

alter table public.holidays_balance enable row level security;

drop policy if exists "Users manage own holidays_balance" on public.holidays_balance;
create policy "Users manage own holidays_balance"
  on public.holidays_balance
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Data API access for signed-in users (RLS above still restricts rows
-- to auth.uid() = user_id). Without these grants PostgREST returns
-- "permission denied for table ...".
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.day_entries to authenticated;
grant select, insert, update, delete on public.holidays_balance to authenticated;

-- Per-user settings (family names, school regions, vacation entitlement).
-- Stored as JSON so new settings need no migration. Names live only here,
-- never in the repository.
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.user_settings enable row level security;
drop policy if exists "Users manage own settings" on public.user_settings;
create policy "Users manage own settings" on public.user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.user_settings to authenticated;

-- Lets a signed-in user delete their own account. The three tables above
-- reference auth.users with "on delete cascade", so their data goes too.
create or replace function public.delete_own_account()
returns void language sql security definer set search_path = ''
as $$ delete from auth.users where id = auth.uid(); $$;
revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
