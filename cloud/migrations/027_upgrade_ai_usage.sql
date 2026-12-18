-- Free-tier AI request accounting for upgrade.id.
create table if not exists public.upgrade_ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  feature text not null check (feature in ('weekly_review','goal_plan','assistant')),
  created_at timestamptz not null default now()
);
create index if not exists upgrade_ai_usage_user_created_idx
  on public.upgrade_ai_usage(user_id, created_at desc);
alter table public.upgrade_ai_usage enable row level security;
drop policy if exists upgrade_ai_usage_select_self on public.upgrade_ai_usage;
create policy upgrade_ai_usage_select_self on public.upgrade_ai_usage
for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists upgrade_ai_usage_insert_self on public.upgrade_ai_usage;
create policy upgrade_ai_usage_insert_self on public.upgrade_ai_usage
for insert to authenticated with check (user_id = (select auth.uid()));
grant select, insert on public.upgrade_ai_usage to authenticated;
