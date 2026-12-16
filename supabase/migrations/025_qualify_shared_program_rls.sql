drop policy if exists upgrade_shared_programs_select_participants on public.upgrade_shared_programs;
create policy upgrade_shared_programs_select_participants on public.upgrade_shared_programs
for select to authenticated using (
  (select auth.uid()) in (created_by,partner_id)
  and exists (select 1 from public.upgrade_partners p
    where (p.inviter_id=upgrade_shared_programs.created_by and p.partner_id=upgrade_shared_programs.partner_id)
       or (p.inviter_id=upgrade_shared_programs.partner_id and p.partner_id=upgrade_shared_programs.created_by))
);
drop policy if exists upgrade_shared_programs_insert_creator on public.upgrade_shared_programs;
create policy upgrade_shared_programs_insert_creator on public.upgrade_shared_programs
for insert to authenticated with check (
  created_by=(select auth.uid())
  and exists (select 1 from public.upgrade_partners p
    where (p.inviter_id=upgrade_shared_programs.created_by and p.partner_id=upgrade_shared_programs.partner_id)
       or (p.inviter_id=upgrade_shared_programs.partner_id and p.partner_id=upgrade_shared_programs.created_by))
);
drop policy if exists upgrade_shared_programs_update_participants on public.upgrade_shared_programs;
create policy upgrade_shared_programs_update_participants on public.upgrade_shared_programs
for update to authenticated using (
  (select auth.uid()) in (created_by,partner_id)
  and exists (select 1 from public.upgrade_partners p
    where (p.inviter_id=upgrade_shared_programs.created_by and p.partner_id=upgrade_shared_programs.partner_id)
       or (p.inviter_id=upgrade_shared_programs.partner_id and p.partner_id=upgrade_shared_programs.created_by))
) with check (
  (select auth.uid()) in (created_by,partner_id)
  and exists (select 1 from public.upgrade_partners p
    where (p.inviter_id=upgrade_shared_programs.created_by and p.partner_id=upgrade_shared_programs.partner_id)
       or (p.inviter_id=upgrade_shared_programs.partner_id and p.partner_id=upgrade_shared_programs.created_by))
);
drop policy if exists upgrade_shared_programs_delete_participants on public.upgrade_shared_programs;
create policy upgrade_shared_programs_delete_participants on public.upgrade_shared_programs
for delete to authenticated using (
  (select auth.uid()) in (created_by,partner_id)
  and exists (select 1 from public.upgrade_partners p
    where (p.inviter_id=upgrade_shared_programs.created_by and p.partner_id=upgrade_shared_programs.partner_id)
       or (p.inviter_id=upgrade_shared_programs.partner_id and p.partner_id=upgrade_shared_programs.created_by))
);
revoke all on public.upgrade_shared_programs,public.upgrade_shared_program_items,public.upgrade_reminders from anon;
grant select,insert,update,delete on public.upgrade_shared_programs,public.upgrade_shared_program_items,public.upgrade_reminders to authenticated;
