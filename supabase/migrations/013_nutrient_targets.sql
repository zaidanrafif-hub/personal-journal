-- 013: target untuk kolom gizi tambahan (dinilai di rapor).
-- target_kind: 'min' = minimal harian (mis. serat 25 g), 'max' = maksimal harian (mis. natrium 2000 mg).
-- Aman diulang.

alter table public.food_nutrients
  add column if not exists target numeric,
  add column if not exists target_kind text;

alter table public.food_nutrients drop constraint if exists food_nutrients_target_kind_check;
alter table public.food_nutrients add constraint food_nutrients_target_kind_check
  check (target_kind is null or target_kind in ('min', 'max'));

alter table public.food_nutrients drop constraint if exists food_nutrients_target_check;
alter table public.food_nutrients add constraint food_nutrients_target_check
  check (target is null or target >= 0);

drop function if exists public.admin_upsert_nutrient(text, text, text, integer, boolean);

create or replace function public.admin_upsert_nutrient(
  p_key text, p_label text, p_unit text, p_sort integer, p_active boolean,
  p_target numeric default null, p_target_kind text default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare was_core boolean;
begin
  if not public.has_permission('food.write') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_key !~ '^[a-z][a-z0-9_]{1,31}$' then raise exception 'kunci kolom tidak valid' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p_label,''))) not between 1 and 40 then raise exception 'nama kolom 1-40 karakter' using errcode = '22023'; end if;
  if p_target is not null and p_target < 0 then raise exception 'target tidak boleh negatif' using errcode = '22023'; end if;
  if p_target_kind is not null and p_target_kind not in ('min', 'max') then raise exception 'arah target harus min atau max' using errcode = '22023'; end if;
  if (p_target is null) <> (p_target_kind is null) then raise exception 'isi target dan arahnya bersamaan' using errcode = '22023'; end if;
  select core into was_core from public.food_nutrients where key = p_key;
  if was_core and coalesce(p_active, true) = false then raise exception 'kolom dasar tidak bisa dinonaktifkan' using errcode = '22023'; end if;
  insert into public.food_nutrients (key, label, unit, sort_order, active, core, target, target_kind, updated_at, updated_by)
    values (p_key, trim(p_label), coalesce(nullif(trim(p_unit),''),'g'), coalesce(p_sort,100), coalesce(p_active,true), false, p_target, p_target_kind, now(), auth.uid())
  on conflict (key) do update set label = excluded.label, unit = excluded.unit, sort_order = excluded.sort_order, active = excluded.active,
    target = excluded.target, target_kind = excluded.target_kind, updated_at = now(), updated_by = auth.uid();
  perform public._audit(auth.uid(), 'food.nutrient', p_key, jsonb_build_object('label', trim(p_label), 'active', coalesce(p_active,true), 'target', p_target, 'kind', p_target_kind));
end $$;

revoke all on function public.admin_upsert_nutrient(text, text, text, integer, boolean, numeric, text) from public, anon;
grant execute on function public.admin_upsert_nutrient(text, text, text, integer, boolean, numeric, text) to authenticated;
