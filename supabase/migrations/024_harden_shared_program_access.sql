drop policy if exists upgrade_shared_programs_delete_participants on public.upgrade_shared_programs;
create policy upgrade_shared_programs_delete_participants on public.upgrade_shared_programs
for delete to authenticated using (
  (select auth.uid()) in (created_by,partner_id)
  and exists (select 1 from public.upgrade_partners p
    where (p.inviter_id=created_by and p.partner_id=partner_id)
       or (p.inviter_id=partner_id and p.partner_id=created_by))
);
drop policy if exists upgrade_shared_program_items_delete_participants on public.upgrade_shared_program_items;
create policy upgrade_shared_program_items_delete_participants on public.upgrade_shared_program_items
for delete to authenticated using (
  exists (select 1 from public.upgrade_shared_programs sp
    join public.upgrade_partners p on
      ((p.inviter_id=sp.created_by and p.partner_id=sp.partner_id)
       or (p.inviter_id=sp.partner_id and p.partner_id=sp.created_by))
    where sp.id=program_id and (select auth.uid()) in (sp.created_by,sp.partner_id))
);
