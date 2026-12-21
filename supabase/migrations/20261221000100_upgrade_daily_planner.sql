-- upgrade.id AI Daily Planner: isolated task store; existing modules remain unchanged.
create table if not exists public.upgrade_daily_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_date date not null default current_date,
  title text not null check (char_length(btrim(title)) between 1 and 180),
  category text not null default 'Lainnya' check (char_length(category) between 1 and 60),
  status text not null default 'planned' check (status in ('planned','completed','cancelled')),
  scheduled_time time,
  source_type text not null default 'manual' check (source_type in ('manual','habit','program_item','goal')),
  source_id uuid,
  source_label text,
  original_text text,
  sort_order integer not null default 0,
  idempotency_key uuid not null default gen_random_uuid(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint upgrade_daily_tasks_user_idempotency_unique unique (user_id, idempotency_key)
);

create index if not exists upgrade_daily_tasks_user_date_idx
  on public.upgrade_daily_tasks (user_id, task_date, sort_order, created_at);
create index if not exists upgrade_daily_tasks_user_status_idx
  on public.upgrade_daily_tasks (user_id, status, task_date);

alter table public.upgrade_daily_tasks enable row level security;

create policy "Users can read own daily planner tasks"
  on public.upgrade_daily_tasks for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create own daily planner tasks"
  on public.upgrade_daily_tasks for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update own daily planner tasks"
  on public.upgrade_daily_tasks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete own daily planner tasks"
  on public.upgrade_daily_tasks for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.upgrade_daily_tasks to authenticated;
