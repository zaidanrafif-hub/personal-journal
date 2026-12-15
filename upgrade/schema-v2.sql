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
