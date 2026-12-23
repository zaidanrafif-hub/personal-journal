-- Allow an invitation sender to clean up any invitation status from their own history.
-- This only removes the invitation record; it does not delete or disconnect an active partner.
drop policy if exists upgrade_partner_invites_sender_delete on public.upgrade_partner_invitations;

create policy upgrade_partner_invites_sender_delete
on public.upgrade_partner_invitations
for delete
to authenticated
using (
  inviter_id = (select auth.uid())
  and public.is_active_user()
);
