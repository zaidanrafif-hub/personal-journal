-- Explicit, opt-in partner progress sharing for upgrade.id.
-- Personal journals, finance, Food Log, and community data are intentionally excluded.

create table if not exists public.upgrade_partner_shares (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  partner_id uuid not null references auth.users(id) on delete cascade,
  share_habits boolean not null default false,
  share_goals boolean not null default false,
  share_programs boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint upgrade_partner_shares_not_self check (owner_id <> partner_id),
  constraint upgrade_partner_shares_pair_unique unique (owner_id, partner_id)
);

create index if not exists upgrade_partner_shares_partner_idx
  on public.upgrade_partner_shares(partner_id, owner_id);

alter table public.upgrade_partner_shares enable row level security;
revoke all on public.upgrade_partner_shares from anon, public, authenticated;
grant select, insert, update, delete on public.upgrade_partner_shares to authenticated;

drop policy if exists upgrade_partner_shares_read_participants on public.upgrade_partner_shares;
create policy upgrade_partner_shares_read_participants
on public.upgrade_partner_shares for select to authenticated
using (
  owner_id = (select auth.uid())
  or (
    partner_id = (select auth.uid())
    and exists (
      select 1 from public.upgrade_partners p
      where (p.inviter_id = owner_id and p.partner_id = partner_id)
         or (p.inviter_id = partner_id and p.partner_id = owner_id)
    )
  )
);

drop policy if exists upgrade_partner_shares_owner_insert on public.upgrade_partner_shares;
create policy upgrade_partner_shares_owner_insert
on public.upgrade_partner_shares for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.upgrade_partners p
    where (p.inviter_id = owner_id and p.partner_id = partner_id)
       or (p.inviter_id = partner_id and p.partner_id = owner_id)
  )
);

drop policy if exists upgrade_partner_shares_owner_update on public.upgrade_partner_shares;
create policy upgrade_partner_shares_owner_update
on public.upgrade_partner_shares for update to authenticated
using (owner_id = (select auth.uid()))
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.upgrade_partners p
    where (p.inviter_id = owner_id and p.partner_id = partner_id)
       or (p.inviter_id = partner_id and p.partner_id = owner_id)
  )
);

drop policy if exists upgrade_partner_shares_owner_delete on public.upgrade_partner_shares;
create policy upgrade_partner_shares_owner_delete
on public.upgrade_partner_shares for delete to authenticated
using (owner_id = (select auth.uid()));

-- Additive SELECT policies: existing owner-only policies remain in place.
drop policy if exists upgrade_partner_shared_habits_read on public.upgrade_habits;
create policy upgrade_partner_shared_habits_read
on public.upgrade_habits for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    where s.owner_id = upgrade_habits.user_id
      and s.partner_id = (select auth.uid())
      and s.share_habits = true
  )
);

drop policy if exists upgrade_partner_shared_habit_logs_read on public.upgrade_habit_logs;
create policy upgrade_partner_shared_habit_logs_read
on public.upgrade_habit_logs for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    where s.owner_id = upgrade_habit_logs.user_id
      and s.partner_id = (select auth.uid())
      and s.share_habits = true
  )
);

drop policy if exists upgrade_partner_shared_goals_read on public.upgrade_goals;
create policy upgrade_partner_shared_goals_read
on public.upgrade_goals for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    where s.owner_id = upgrade_goals.user_id
      and s.partner_id = (select auth.uid())
      and s.share_goals = true
  )
);

drop policy if exists upgrade_partner_shared_programs_read on public.upgrade_programs;
create policy upgrade_partner_shared_programs_read
on public.upgrade_programs for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    where s.owner_id = upgrade_programs.user_id
      and s.partner_id = (select auth.uid())
      and s.share_programs = true
  )
);

drop policy if exists upgrade_partner_shared_program_items_read on public.upgrade_program_items;
create policy upgrade_partner_shared_program_items_read
on public.upgrade_program_items for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    where s.owner_id = upgrade_program_items.user_id
      and s.partner_id = (select auth.uid())
      and s.share_programs = true
  )
);

grant select on public.upgrade_habits, public.upgrade_habit_logs,
  public.upgrade_goals, public.upgrade_programs, public.upgrade_program_items
to authenticated;
