-- Pasangan yang sudah terhubung boleh MELIHAT isian harian (tidak mengedit).
-- Penambahan saja: tidak ada yang dihapus. Fase haid disaring di API kecuali pemiliknya mengaktifkannya.
alter table public.hub_accounts
  add column if not exists partner_label text,
  add column if not exists share_haid boolean not null default false;

drop policy if exists cme_partner_read on public.custom_module_entries;
create policy cme_partner_read on public.custom_module_entries
  for select using (public.is_my_partner(user_id));

-- Status pasangan: tambah nama tampilan yang diatur sendiri dan izin fase haid pasangan.
create or replace function public.partner_status()
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare uid uuid := auth.uid(); me public.hub_accounts; them public.hub_accounts; mail text;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into me from public.hub_accounts where user_id = uid;
  if not found or me.partner_id is null then return jsonb_build_object('status', 'none'); end if;
  select * into them from public.hub_accounts where user_id = me.partner_id;
  select lower(email) into mail from auth.users where id = me.partner_id;
  if found and them.partner_id = uid then
    return jsonb_build_object(
      'status', 'linked',
      'name', coalesce(me.partner_label, them.display_name, split_part(mail, '@', 1)),
      'label', me.partner_label,
      'email', mail,
      'daily_kcal_target', them.daily_kcal_target,
      'share_haid', them.share_haid,
      'my_share_haid', me.share_haid);
  end if;
  return jsonb_build_object('status', 'pending', 'email', mail);
end $$;

-- Atur nama tampilan pasangan dan izin fase haid (dua-duanya bisa diubah pemiliknya kapan saja).
create or replace function public.partner_settings_save(p_label text, p_share_haid boolean)
returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.hub_accounts
     set partner_label = nullif(btrim(coalesce(p_label, '')), ''),
         share_haid = coalesce(p_share_haid, false),
         updated_at = now()
   where user_id = uid;
end $$;
