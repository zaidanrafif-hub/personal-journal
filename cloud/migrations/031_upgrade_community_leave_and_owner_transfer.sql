-- Allow a member to revoke their own community access.
-- If the owner leaves, ownership transfers to the earliest remaining member.
-- If the owner is the last member, the community is removed.
CREATE OR REPLACE FUNCTION public.upgrade_leave_community(p_community_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_uid uuid := auth.uid(); v_owner uuid; v_next_owner uuid;
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Akun tidak aktif atau sesi tidak valid.' USING ERRCODE = '42501';
  END IF;
  SELECT owner_id INTO v_owner FROM public.upgrade_communities WHERE id=p_community_id FOR UPDATE;
  IF v_owner IS NULL THEN RAISE EXCEPTION 'Komunitas tidak ditemukan.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.upgrade_community_members WHERE community_id=p_community_id AND user_id=v_uid) THEN
    RAISE EXCEPTION 'Kamu bukan anggota komunitas ini.';
  END IF;
  IF v_owner=v_uid THEN
    SELECT user_id INTO v_next_owner FROM public.upgrade_community_members
    WHERE community_id=p_community_id AND user_id<>v_uid
    ORDER BY joined_at ASC,id ASC LIMIT 1 FOR UPDATE;
    IF v_next_owner IS NULL THEN
      DELETE FROM public.upgrade_communities WHERE id=p_community_id;
      RETURN jsonb_build_object('status','deleted');
    END IF;
    UPDATE public.upgrade_communities SET owner_id=v_next_owner WHERE id=p_community_id;
    UPDATE public.upgrade_community_members SET role='owner' WHERE community_id=p_community_id AND user_id=v_next_owner;
  END IF;
  DELETE FROM public.upgrade_community_members WHERE community_id=p_community_id AND user_id=v_uid;
  RETURN jsonb_build_object('status','left','ownership_transferred',v_owner=v_uid,'new_owner_id',v_next_owner);
END;
$function$;
REVOKE ALL ON FUNCTION public.upgrade_leave_community(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upgrade_leave_community(uuid) TO authenticated;
