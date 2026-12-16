drop policy if exists upgrade_partner_shares_read_participants on public.upgrade_partner_shares;
create policy upgrade_partner_shares_read_participants
on public.upgrade_partner_shares for select to authenticated
using (
  owner_id = (select auth.uid())
  or (
    partner_id = (select auth.uid())
    and exists (
      select 1 from public.upgrade_partners p
      where (p.inviter_id = public.upgrade_partner_shares.owner_id
             and p.partner_id = public.upgrade_partner_shares.partner_id)
         or (p.inviter_id = public.upgrade_partner_shares.partner_id
             and p.partner_id = public.upgrade_partner_shares.owner_id)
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
    where (p.inviter_id = public.upgrade_partner_shares.owner_id
           and p.partner_id = public.upgrade_partner_shares.partner_id)
       or (p.inviter_id = public.upgrade_partner_shares.partner_id
           and p.partner_id = public.upgrade_partner_shares.owner_id)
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
    where (p.inviter_id = public.upgrade_partner_shares.owner_id
           and p.partner_id = public.upgrade_partner_shares.partner_id)
       or (p.inviter_id = public.upgrade_partner_shares.partner_id
           and p.partner_id = public.upgrade_partner_shares.owner_id)
  )
);

drop policy if exists upgrade_partner_shared_habits_read on public.upgrade_habits;
create policy upgrade_partner_shared_habits_read
on public.upgrade_habits for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    join public.upgrade_partners p
      on ((p.inviter_id = s.owner_id and p.partner_id = s.partner_id)
       or (p.inviter_id = s.partner_id and p.partner_id = s.owner_id))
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
    join public.upgrade_partners p
      on ((p.inviter_id = s.owner_id and p.partner_id = s.partner_id)
       or (p.inviter_id = s.partner_id and p.partner_id = s.owner_id))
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
    join public.upgrade_partners p
      on ((p.inviter_id = s.owner_id and p.partner_id = s.partner_id)
       or (p.inviter_id = s.partner_id and p.partner_id = s.owner_id))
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
    join public.upgrade_partners p
      on ((p.inviter_id = s.owner_id and p.partner_id = s.partner_id)
       or (p.inviter_id = s.partner_id and p.partner_id = s.owner_id))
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
    join public.upgrade_partners p
      on ((p.inviter_id = s.owner_id and p.partner_id = s.partner_id)
       or (p.inviter_id = s.partner_id and p.partner_id = s.owner_id))
    where s.owner_id = upgrade_program_items.user_id
      and s.partner_id = (select auth.uid())
      and s.share_programs = true
  )
);
