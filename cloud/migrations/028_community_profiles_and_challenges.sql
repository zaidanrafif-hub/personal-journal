-- Community profiles and shared challenges. Personal Journal data remains outside this schema.
create table if not exists public.upgrade_community_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  bio text not null default '' check (char_length(bio) <= 240),
  updated_at timestamptz not null default now()
);
alter table public.upgrade_community_profiles enable row level security;
drop policy if exists upgrade_community_profiles_select_peers on public.upgrade_community_profiles;
create policy upgrade_community_profiles_select_peers on public.upgrade_community_profiles
for select to authenticated using (
  user_id = (select auth.uid()) or exists (
    select 1 from public.upgrade_community_members mine
    join public.upgrade_community_members peer on peer.community_id = mine.community_id
    where mine.user_id = (select auth.uid())
      and peer.user_id = upgrade_community_profiles.user_id
  )
);
drop policy if exists upgrade_community_profiles_insert_self on public.upgrade_community_profiles;
create policy upgrade_community_profiles_insert_self on public.upgrade_community_profiles
for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists upgrade_community_profiles_update_self on public.upgrade_community_profiles;
create policy upgrade_community_profiles_update_self on public.upgrade_community_profiles
for update to authenticated using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
drop policy if exists upgrade_community_profiles_delete_self on public.upgrade_community_profiles;
create policy upgrade_community_profiles_delete_self on public.upgrade_community_profiles
for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, update, delete on public.upgrade_community_profiles to authenticated;

create table if not exists public.upgrade_community_challenges (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.upgrade_communities(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 100),
  description text not null default '' check (char_length(description) <= 500),
  starts_on date not null default current_date,
  ends_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint upgrade_community_challenges_dates_check check (ends_on >= starts_on)
);
create index if not exists upgrade_community_challenges_community_idx on public.upgrade_community_challenges(community_id, starts_on, ends_on);
alter table public.upgrade_community_challenges enable row level security;
drop policy if exists upgrade_community_challenges_select_members on public.upgrade_community_challenges;
create policy upgrade_community_challenges_select_members on public.upgrade_community_challenges
for select to authenticated using (private.is_community_member(community_id));
drop policy if exists upgrade_community_challenges_insert_members on public.upgrade_community_challenges;
create policy upgrade_community_challenges_insert_members on public.upgrade_community_challenges
for insert to authenticated with check (created_by = (select auth.uid()) and private.is_community_member(community_id));
drop policy if exists upgrade_community_challenges_update_creator on public.upgrade_community_challenges;
create policy upgrade_community_challenges_update_creator on public.upgrade_community_challenges
for update to authenticated using (created_by = (select auth.uid()) and private.is_community_member(community_id))
with check (created_by = (select auth.uid()) and private.is_community_member(community_id));
drop policy if exists upgrade_community_challenges_delete_creator on public.upgrade_community_challenges;
create policy upgrade_community_challenges_delete_creator on public.upgrade_community_challenges
for delete to authenticated using (created_by = (select auth.uid()) and private.is_community_member(community_id));
grant select, insert, update, delete on public.upgrade_community_challenges to authenticated;

create table if not exists public.upgrade_community_challenge_members (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.upgrade_community_challenges(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  constraint upgrade_community_challenge_members_unique unique (challenge_id, user_id)
);
create index if not exists upgrade_community_challenge_members_user_idx on public.upgrade_community_challenge_members(user_id, challenge_id);
alter table public.upgrade_community_challenge_members enable row level security;
drop policy if exists upgrade_community_challenge_members_select_members on public.upgrade_community_challenge_members;
create policy upgrade_community_challenge_members_select_members on public.upgrade_community_challenge_members
for select to authenticated using (
  exists (select 1 from public.upgrade_community_challenges c where c.id = challenge_id and private.is_community_member(c.community_id))
);
drop policy if exists upgrade_community_challenge_members_insert_self on public.upgrade_community_challenge_members;
create policy upgrade_community_challenge_members_insert_self on public.upgrade_community_challenge_members
for insert to authenticated with check (
  user_id = (select auth.uid()) and exists (
    select 1 from public.upgrade_community_challenges c where c.id = challenge_id and private.is_community_member(c.community_id)
  )
);
drop policy if exists upgrade_community_challenge_members_delete_self on public.upgrade_community_challenge_members;
create policy upgrade_community_challenge_members_delete_self on public.upgrade_community_challenge_members
for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, delete on public.upgrade_community_challenge_members to authenticated;

create table if not exists public.upgrade_community_challenge_logs (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.upgrade_community_challenges(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_date date not null default current_date,
  note text not null default '' check (char_length(note) <= 240),
  created_at timestamptz not null default now(),
  constraint upgrade_community_challenge_logs_unique unique (challenge_id, user_id, activity_date)
);
create index if not exists upgrade_community_challenge_logs_user_idx on public.upgrade_community_challenge_logs(user_id, activity_date desc);
alter table public.upgrade_community_challenge_logs enable row level security;
drop policy if exists upgrade_community_challenge_logs_select_members on public.upgrade_community_challenge_logs;
create policy upgrade_community_challenge_logs_select_members on public.upgrade_community_challenge_logs
for select to authenticated using (
  exists (select 1 from public.upgrade_community_challenges c where c.id = challenge_id and private.is_community_member(c.community_id))
);
drop policy if exists upgrade_community_challenge_logs_insert_self on public.upgrade_community_challenge_logs;
create policy upgrade_community_challenge_logs_insert_self on public.upgrade_community_challenge_logs
for insert to authenticated with check (
  user_id = (select auth.uid()) and exists (
    select 1 from public.upgrade_community_challenge_members cm
    where cm.challenge_id = upgrade_community_challenge_logs.challenge_id and cm.user_id = (select auth.uid())
  )
);
drop policy if exists upgrade_community_challenge_logs_delete_self on public.upgrade_community_challenge_logs;
create policy upgrade_community_challenge_logs_delete_self on public.upgrade_community_challenge_logs
for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, delete on public.upgrade_community_challenge_logs to authenticated;
