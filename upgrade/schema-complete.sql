-- Consolidated upgrade.id schema. Review and run only after approval in the intended Supabase environment.

-- upgrade.id v1 — isolated tables; does not alter Personal Journal or Food Log tables.
-- Review this migration before running it in the production project.
create table if not exists public.upgrade_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null check (char_length(title) between 1 and 100),
  description text not null default '',
  category text not null default 'Pribadi',
  due_date date,
  progress integer not null default 0 check (progress between 0 and 100),
  status text not null default 'active' check (status in ('active','completed','paused')),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.upgrade_habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 100),
  category text not null default 'Pribadi',
  frequency text not null default 'Harian' check (frequency in ('Harian','Hari kerja','Mingguan')),
  target numeric check (target is null or target > 0),
  unit text not null default 'kali',
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(id,user_id)
);
create table if not exists public.upgrade_habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  habit_id uuid not null,
  activity_date date not null,
  completed boolean not null default false,
  value numeric,
  note text not null default '',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint upgrade_habit_logs_habit_owner_fk foreign key (habit_id,user_id)
    references public.upgrade_habits(id,user_id) on delete cascade,
  unique(habit_id,activity_date)
);
create table if not exists public.upgrade_journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  entry_date date not null,
  mood text not null default 'Biasa',
  content text not null check (char_length(content) <= 8000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id,entry_date)
);
create table if not exists public.upgrade_programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null check (char_length(title) between 1 and 100),
  category text not null default 'Pengembangan diri',
  description text not null default '',
  start_date date not null default current_date,
  end_date date,
  status text not null default 'Berjalan' check (status in ('Berjalan','Selesai','Jeda')),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists upgrade_goals_user_status_idx on public.upgrade_goals(user_id,status);
create index if not exists upgrade_habits_user_idx on public.upgrade_habits(user_id);
create index if not exists upgrade_logs_user_date_idx on public.upgrade_habit_logs(user_id,activity_date desc);
create index if not exists upgrade_journal_user_date_idx on public.upgrade_journal_entries(user_id,entry_date desc);
create index if not exists upgrade_programs_user_idx on public.upgrade_programs(user_id);

alter table public.upgrade_goals enable row level security;
alter table public.upgrade_habits enable row level security;
alter table public.upgrade_habit_logs enable row level security;
alter table public.upgrade_journal_entries enable row level security;
alter table public.upgrade_programs enable row level security;

drop policy if exists "upgrade_goals_owner_all" on public.upgrade_goals;
create policy "upgrade_goals_owner_all" on public.upgrade_goals for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "upgrade_habits_owner_all" on public.upgrade_habits;
create policy "upgrade_habits_owner_all" on public.upgrade_habits for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "upgrade_logs_owner_all" on public.upgrade_habit_logs;
create policy "upgrade_logs_owner_all" on public.upgrade_habit_logs for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "upgrade_journal_owner_all" on public.upgrade_journal_entries;
create policy "upgrade_journal_owner_all" on public.upgrade_journal_entries for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "upgrade_programs_owner_all" on public.upgrade_programs;
create policy "upgrade_programs_owner_all" on public.upgrade_programs for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select,insert,update,delete on public.upgrade_goals to authenticated;
grant select,insert,update,delete on public.upgrade_habits to authenticated;
grant select,insert,update,delete on public.upgrade_habit_logs to authenticated;
grant select,insert,update,delete on public.upgrade_journal_entries to authenticated;
grant select,insert,update,delete on public.upgrade_programs to authenticated;

-- No community access is granted here. Community policies will be added only after
-- membership, invite-code and shared-progress rules are designed and tested.


-- upgrade.id additive foundation v2
-- Safe to review: adds only upgrade_* tables/indexes/policies. Does not alter Personal Journal or Food Log.
begin;

create unique index if not exists upgrade_goals_id_user_uidx
  on public.upgrade_goals(id,user_id);
create unique index if not exists upgrade_programs_id_user_uidx
  on public.upgrade_programs(id,user_id);

create table if not exists public.upgrade_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_id uuid not null,
  title text not null check (char_length(title) between 1 and 140),
  due_date date,
  status text not null default 'pending' check (status in ('pending','completed')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint upgrade_milestones_goal_owner_fk
    foreign key(goal_id,user_id) references public.upgrade_goals(id,user_id) on delete cascade
);

create table if not exists public.upgrade_program_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  program_id uuid not null,
  item_type text not null check (item_type in ('goal','habit','task')),
  goal_id uuid,
  habit_id uuid,
  title text not null check (char_length(title) between 1 and 140),
  description text not null default '',
  sort_order integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint upgrade_program_items_program_owner_fk
    foreign key(program_id,user_id) references public.upgrade_programs(id,user_id) on delete cascade,
  constraint upgrade_program_items_goal_owner_fk
    foreign key(goal_id,user_id) references public.upgrade_goals(id,user_id) on delete cascade,
  constraint upgrade_program_items_habit_owner_fk
    foreign key(habit_id,user_id) references public.upgrade_habits(id,user_id) on delete cascade,
  constraint upgrade_program_items_type_ref_check check (
    (item_type = 'goal' and goal_id is not null and habit_id is null) or
    (item_type = 'habit' and habit_id is not null and goal_id is null) or
    (item_type = 'task' and goal_id is null and habit_id is null)
  )
);

create table if not exists public.upgrade_reflections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  period_type text not null check (period_type in ('week','month','year')),
  period_start date not null,
  content text not null default '' check (char_length(content) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id,period_type,period_start)
);

create index if not exists upgrade_milestones_goal_idx
  on public.upgrade_milestones(user_id,goal_id,sort_order);
create index if not exists upgrade_program_items_program_idx
  on public.upgrade_program_items(user_id,program_id,sort_order);
create index if not exists upgrade_reflections_period_idx
  on public.upgrade_reflections(user_id,period_type,period_start desc);

alter table public.upgrade_milestones enable row level security;
alter table public.upgrade_program_items enable row level security;
alter table public.upgrade_reflections enable row level security;

drop policy if exists upgrade_milestones_owner_all on public.upgrade_milestones;
create policy upgrade_milestones_owner_all on public.upgrade_milestones
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists upgrade_program_items_owner_all on public.upgrade_program_items;
create policy upgrade_program_items_owner_all on public.upgrade_program_items
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists upgrade_reflections_owner_all on public.upgrade_reflections;
create policy upgrade_reflections_owner_all on public.upgrade_reflections
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select,insert,update,delete on public.upgrade_milestones to authenticated;
grant select,insert,update,delete on public.upgrade_program_items to authenticated;
grant select,insert,update,delete on public.upgrade_reflections to authenticated;

commit;


-- Database-level uniqueness for program links.
create unique index if not exists upgrade_program_items_unique_goal
  on public.upgrade_program_items(program_id, goal_id)
  where item_type = 'goal' and goal_id is not null;
create unique index if not exists upgrade_program_items_unique_habit
  on public.upgrade_program_items(program_id, habit_id)
  where item_type = 'habit' and habit_id is not null;

-- These tables are private to authenticated users; do not expose them to anon/PUBLIC.
revoke all privileges on table
  public.upgrade_goals,
  public.upgrade_habits,
  public.upgrade_habit_logs,
  public.upgrade_journal_entries,
  public.upgrade_programs,
  public.upgrade_milestones,
  public.upgrade_program_items,
  public.upgrade_reflections
from anon, public;

grant select, insert, update, delete on table
  public.upgrade_goals,
  public.upgrade_habits,
  public.upgrade_habit_logs,
  public.upgrade_journal_entries,
  public.upgrade_programs,
  public.upgrade_milestones,
  public.upgrade_program_items,
  public.upgrade_reflections
to authenticated;

-- Keep browser-role permissions limited to row-level CRUD.
-- TRUNCATE bypasses RLS; REFERENCES and TRIGGER are not needed by the client.
revoke truncate, references, trigger on table
  public.upgrade_goals,
  public.upgrade_habits,
  public.upgrade_habit_logs,
  public.upgrade_journal_entries,
  public.upgrade_programs,
  public.upgrade_milestones,
  public.upgrade_program_items,
  public.upgrade_reflections
from authenticated;


-- upgrade.id Program Planner v1
-- Additive only: does not alter Personal Journal or Food Log tables.
alter table public.upgrade_programs
  add column if not exists main_goal_id uuid,
  add column if not exists evaluation text not null default '';

alter table public.upgrade_program_items
  add column if not exists phase_title text not null default 'Tahap 1',
  add column if not exists is_completed boolean not null default false,
  add column if not exists due_date date,
  add column if not exists completed_at timestamptz;

create index if not exists upgrade_program_items_program_phase_idx
  on public.upgrade_program_items(user_id, program_id, phase_title, sort_order);

comment on column public.upgrade_programs.main_goal_id is
  'Optional primary goal reference; app only resolves goals owned by the current user.';
comment on column public.upgrade_programs.evaluation is
  'Private evaluation notes for this program.';
comment on column public.upgrade_program_items.phase_title is
  'Phase grouping label within a program.';
comment on column public.upgrade_program_items.is_completed is
  'Completion state for task-type program items; habits and goals keep their source state.';
