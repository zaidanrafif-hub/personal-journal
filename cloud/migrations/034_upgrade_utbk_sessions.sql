create table if not exists public.upgrade_utbk_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  studied_on date not null default current_date,
  subtest text not null check (subtest in ('PU','PPU','PBM','PK','LBI','LBE','PM')),
  topic text,
  question_total integer check (question_total is null or question_total between 0 and 500),
  correct_count integer check (correct_count is null or correct_count between 0 and 500),
  wrong_count integer check (wrong_count is null or wrong_count between 0 and 500),
  unsure_count integer check (unsure_count is null or unsure_count between 0 and 500),
  duration_minutes integer check (duration_minutes is null or duration_minutes between 0 and 1440),
  score numeric(7,2) check (score is null or score between 0 and 1000),
  weak_concepts text[] not null default '{}',
  mistake_causes text[] not null default '{}',
  next_action text,
  source text not null default 'command_center' check (source in ('command_center','manual','ruangguru')),
  original_text text,
  created_at timestamptz not null default now(),
  constraint upgrade_utbk_counts_not_over_total check (
    question_total is null or
    coalesce(correct_count,0) + coalesce(wrong_count,0) + coalesce(unsure_count,0) <= question_total
  )
);

create index if not exists upgrade_utbk_sessions_user_date_idx
  on public.upgrade_utbk_sessions (user_id, studied_on desc, created_at desc);

alter table public.upgrade_utbk_sessions enable row level security;

drop policy if exists "Users can read own UTBK sessions" on public.upgrade_utbk_sessions;
create policy "Users can read own UTBK sessions"
  on public.upgrade_utbk_sessions for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own UTBK sessions" on public.upgrade_utbk_sessions;
create policy "Users can insert own UTBK sessions"
  on public.upgrade_utbk_sessions for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own UTBK sessions" on public.upgrade_utbk_sessions;
create policy "Users can update own UTBK sessions"
  on public.upgrade_utbk_sessions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own UTBK sessions" on public.upgrade_utbk_sessions;
create policy "Users can delete own UTBK sessions"
  on public.upgrade_utbk_sessions for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.upgrade_utbk_sessions to authenticated;
