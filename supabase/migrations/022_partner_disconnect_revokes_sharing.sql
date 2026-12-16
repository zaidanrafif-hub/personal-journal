drop policy if exists upgrade_partner_shares_owner_delete on public.upgrade_partner_shares;
create policy upgrade_partner_shares_participant_delete
on public.upgrade_partner_shares for delete to authenticated
using (
  owner_id = (select auth.uid())
  or partner_id = (select auth.uid())
);
