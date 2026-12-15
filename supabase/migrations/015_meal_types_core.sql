-- 015: waktu makan dibatasi ke empat jenis utama yang dipakai aplikasi.
-- Kolom food_logs.meal_type hanya menerima breakfast, lunch, dinner, snack (migrasi 005),
-- jadi kunci lain (mis. olahraga, tidur) tidak bisa tampil atau dipakai mencatat.
-- Yang bisa diubah: nama tampil, urutan, dan tampil/sembunyi. Yang tidak dipakai bisa dihapus.
-- Aman diulang.

create or replace function public.admin_upsert_meal_type(p_key text, p_label text, p_sort int, p_active boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.has_permission('food.write') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_key not in ('breakfast','lunch','dinner','snack') then
    raise exception 'Waktu makan lain tidak didukung. Yang tersedia: sarapan, makan siang, makan malam, camilan.' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_label,''))) not between 1 and 40 then raise exception 'nama waktu makan 1-40 karakter' using errcode = '22023'; end if;
  insert into public.food_meal_types (key, label, sort_order, active, updated_at, updated_by)
    values (p_key, trim(p_label), coalesce(p_sort, 100), coalesce(p_active, true), now(), auth.uid())
  on conflict (key) do update set label = excluded.label, sort_order = excluded.sort_order, active = excluded.active, updated_at = now(), updated_by = auth.uid();
  perform public._audit(auth.uid(), 'food.meal_type', p_key, jsonb_build_object('label', trim(p_label), 'active', coalesce(p_active,true)));
end $$;

create or replace function public.admin_delete_meal_type(p_key text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if not public.has_permission('food.write') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_key in ('breakfast','lunch','dinner','snack') then
    raise exception 'Waktu makan utama tidak bisa dihapus. Sembunyikan saja.' using errcode = '22023';
  end if;
  select count(*) into n from public.food_logs where meal_type = p_key;
  if n > 0 then
    raise exception 'Masih dipakai oleh % catatan. Sembunyikan saja.', n using errcode = '22023';
  end if;
  delete from public.food_meal_types where key = p_key;
  perform public._audit(auth.uid(), 'food.meal_type_delete', p_key, '{}'::jsonb);
end $$;

revoke all on function public.admin_upsert_meal_type(text, text, int, boolean) from public, anon;
grant execute on function public.admin_upsert_meal_type(text, text, int, boolean) to authenticated;
revoke all on function public.admin_delete_meal_type(text) from public, anon;
grant execute on function public.admin_delete_meal_type(text) to authenticated;
