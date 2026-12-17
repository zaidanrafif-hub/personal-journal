-- Central permission and privacy controls for upgrade.id.
create table if not exists public.upgrade_user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  notifications_enabled boolean not null default true,
  ai_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.upgrade_user_settings enable row level security;
revoke all on public.upgrade_user_settings from anon, public;
grant select, insert, update, delete on public.upgrade_user_settings to authenticated;
drop policy if exists upgrade_user_settings_owner_all on public.upgrade_user_settings;
create policy upgrade_user_settings_owner_all on public.upgrade_user_settings
for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

alter table public.upgrade_community_profiles
  add column if not exists visible_to_community boolean not null default true;
drop policy if exists upgrade_community_profiles_select_peers on public.upgrade_community_profiles;
create policy upgrade_community_profiles_select_peers on public.upgrade_community_profiles
for select to authenticated using (
  user_id = (select auth.uid()) or (
    visible_to_community = true and exists (
      select 1 from public.upgrade_community_members mine
      join public.upgrade_community_members peer on peer.community_id = mine.community_id
      where mine.user_id = (select auth.uid())
        and peer.user_id = upgrade_community_profiles.user_id
    )
  )
);
