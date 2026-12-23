create or replace function public.upgrade_remove_partner(p_partner_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_share_count integer := 0;
  v_connection_count integer := 0;
begin
  if v_uid is null or not public.is_active_user() then
    raise exception 'Akun tidak aktif atau sesi tidak valid.' using errcode = '42501';
  end if;

  if p_partner_id is null or p_partner_id = v_uid then
    raise exception 'Partner yang dipilih tidak valid.';
  end if;

  delete from public.upgrade_partner_shares
  where (owner_id = v_uid and partner_id = p_partner_id)
     or (owner_id = p_partner_id and partner_id = v_uid);
  get diagnostics v_share_count = row_count;

  delete from public.upgrade_partners
  where (inviter_id = v_uid and partner_id = p_partner_id)
     or (inviter_id = p_partner_id and partner_id = v_uid);
  get diagnostics v_connection_count = row_count;

  if v_connection_count = 0 then
    raise exception 'Koneksi partner tidak ditemukan atau tidak dapat dihapus.';
  end if;

  return jsonb_build_object(
    'status', 'removed',
    'connections_deleted', v_connection_count,
    'sharing_permissions_deleted', v_share_count
  );
end;
$function$;

revoke execute on function public.upgrade_remove_partner(uuid) from public, anon;
grant execute on function public.upgrade_remove_partner(uuid) to authenticated;
