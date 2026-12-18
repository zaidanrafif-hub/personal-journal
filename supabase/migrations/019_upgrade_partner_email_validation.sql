-- Correct email validation for Partner invitations.
-- Additive function replacement only; no tables, data, or unrelated modules are changed.
create or replace function public.upgrade_create_partner_invitation(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_id uuid;
  v_token uuid;
  v_sender_email text;
begin
  if auth.uid() is null then
    raise exception 'Silakan masuk terlebih dahulu.';
  end if;

  v_email := lower(btrim(coalesce(p_email, '')));
  if v_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then
    raise exception 'Masukkan alamat email yang valid.';
  end if;

  v_sender_email := lower(coalesce((select auth.jwt()->>'email'), ''));
  if v_email = v_sender_email then
    raise exception 'Kamu tidak bisa mengundang email sendiri.';
  end if;

  if exists (
    select 1
    from public.upgrade_partners p
    join auth.users u
      on u.id = case when p.inviter_id = auth.uid() then p.partner_id else p.inviter_id end
    where (p.inviter_id = auth.uid() or p.partner_id = auth.uid())
      and lower(u.email) = v_email
  ) then
    raise exception 'Email ini sudah terhubung sebagai partner.';
  end if;

  if exists (
    select 1
    from public.upgrade_partner_invitations i
    where i.inviter_id = auth.uid()
      and i.invitee_email = v_email
      and i.status = 'pending'
      and i.expires_at > now()
  ) then
    raise exception 'Undangan untuk email ini masih menunggu jawaban.';
  end if;

  insert into public.upgrade_partner_invitations(inviter_id, invitee_email)
  values (auth.uid(), v_email)
  returning id, token into v_id, v_token;

  return jsonb_build_object('id', v_id, 'token', v_token, 'email', v_email);
end;
$$;

revoke all on function public.upgrade_create_partner_invitation(text) from public, anon;
grant execute on function public.upgrade_create_partner_invitation(text) to authenticated;
