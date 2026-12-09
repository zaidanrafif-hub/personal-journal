-- ============================================================================
-- 006 - Food Log di dasbor admin: waktu makan, kolom gizi, tabel makanan
-- Jalankan SETELAH 001-005. Jalankan sekali: SQL Editor -> New query -> tempel -> Run.
-- Aman diulang (idempotent). TIDAK menyentuh food_logs, food_items, journal_data, atau tabel Keuangan.
-- ============================================================================

-- ---------- Izin baru (daftar 004 + food.*) ----------
create or replace function public.all_permissions() returns text[]
language sql immutable as $$
  select array['overview.read','users.read','users.write','roles.read','roles.write',
    'branding.read','branding.write','cms.read','cms.write','media.read','media.write',
    'comms.read','comms.write','support.read','support.write','analytics.read',
    'settings.read','settings.write','maintenance.write','security.read','audit.read',
    'backup.read','backup.write','data.import','data.export',
    'modules.read','modules.write','features.read','features.write',
    'layout.read','layout.write','layout.publish','releases.read','releases.write',
    'food.read','food.write']
$$;

-- ---------- Tabel ----------
create table if not exists public.food_meal_types (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]{1,31}$'),
  label      text not null check (char_length(label) between 1 and 40),
  sort_order int  not null default 100,
  active     boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create table if not exists public.food_nutrients (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]{1,31}$'),
  label      text not null check (char_length(label) between 1 and 40),
  unit       text not null default 'g' check (char_length(unit) between 1 and 10),
  sort_order int  not null default 100,
  active     boolean not null default true,
  core       boolean not null default false,   -- kalori dan makro dasar: tidak boleh dinonaktifkan
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create table if not exists public.food_catalog (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (char_length(name) between 2 and 80),
  aliases    text[] not null default '{}',
  unit_default text not null default 'porsi' check (char_length(unit_default) between 1 and 20),
  units      jsonb not null default '{}'::jsonb check (pg_column_size(units) <= 2000),     -- {"piring": 250, ...} gram/ml per satuan
  per100     jsonb not null default '{}'::jsonb check (pg_column_size(per100) <= 2000),    -- {"kcal": 130, "protein": 2.7, ...} per 100 g/ml
  active     boolean not null default true,
  sort_order int not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

-- ---------- Data awal: waktu makan dan kolom gizi ----------
insert into public.food_meal_types (key, label, sort_order) values
  ('breakfast','Sarapan',10), ('lunch','Makan siang',20), ('dinner','Makan malam',30), ('snack','Camilan',40)
on conflict (key) do nothing;

insert into public.food_nutrients (key, label, unit, sort_order, core) values
  ('kcal','Kalori','kkal',10,true), ('protein','Protein','g',20,true),
  ('carbs','Karbo','g',30,true), ('fat','Lemak','g',40,true)
on conflict (key) do nothing;

-- ---------- Fungsi admin ----------
create or replace function public.admin_upsert_meal_type(p_key text, p_label text, p_sort int, p_active boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.has_permission('food.write') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_key !~ '^[a-z][a-z0-9_]{1,31}$' then raise exception 'kunci waktu makan tidak valid' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p_label,''))) not between 1 and 40 then raise exception 'nama waktu makan 1-40 karakter' using errcode = '22023'; end if;
  insert into public.food_meal_types (key, label, sort_order, active, updated_at, updated_by)
    values (p_key, trim(p_label), coalesce(p_sort, 100), coalesce(p_active, true), now(), auth.uid())
  on conflict (key) do update set label = excluded.label, sort_order = excluded.sort_order, active = excluded.active, updated_at = now(), updated_by = auth.uid();
  perform public._audit(auth.uid(), 'food.meal_type', p_key, jsonb_build_object('label', trim(p_label), 'active', coalesce(p_active,true)));
end $$;

create or replace function public.admin_upsert_nutrient(p_key text, p_label text, p_unit text, p_sort int, p_active boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare was_core boolean;
begin
  if not public.has_permission('food.write') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_key !~ '^[a-z][a-z0-9_]{1,31}$' then raise exception 'kunci kolom tidak valid' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p_label,''))) not between 1 and 40 then raise exception 'nama kolom 1-40 karakter' using errcode = '22023'; end if;
  select core into was_core from public.food_nutrients where key = p_key;
  if was_core and coalesce(p_active, true) = false then raise exception 'kolom dasar tidak bisa dinonaktifkan' using errcode = '22023'; end if;
  insert into public.food_nutrients (key, label, unit, sort_order, active, core, updated_at, updated_by)
    values (p_key, trim(p_label), coalesce(nullif(trim(p_unit),''),'g'), coalesce(p_sort,100), coalesce(p_active,true), false, now(), auth.uid())
  on conflict (key) do update set label = excluded.label, unit = excluded.unit, sort_order = excluded.sort_order, active = excluded.active, updated_at = now(), updated_by = auth.uid();
  perform public._audit(auth.uid(), 'food.nutrient', p_key, jsonb_build_object('label', trim(p_label), 'active', coalesce(p_active,true)));
end $$;

-- Validasi satu makanan. Dipakai oleh admin_upsert_food dan admin_import_food_catalog.
create or replace function public._food_clean(p jsonb) returns table (name text, aliases text[], unit_default text, units jsonb, per100 jsonb, active boolean, sort_order int)
language plpgsql stable set search_path = public, pg_temp as $$
declare k text; v jsonb; nut jsonb := '{}'::jsonb; u jsonb := '{}'::jsonb; al text[];
begin
  if jsonb_typeof(p) <> 'object' then raise exception 'data makanan harus objek' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p->>'name',''))) not between 2 and 80 then raise exception 'nama makanan 2-80 karakter' using errcode = '22023'; end if;
  if jsonb_typeof(coalesce(p->'nutrients','{}'::jsonb)) <> 'object' then raise exception 'nutrients harus objek' using errcode = '22023'; end if;
  for k, v in select * from jsonb_each(coalesce(p->'nutrients','{}'::jsonb)) loop
    if not exists (select 1 from public.food_nutrients where key = k) then raise exception 'kolom gizi tidak dikenal: %', k using errcode = '22023'; end if;
    if jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric not between 0 and 100000 then raise exception 'nilai % harus angka 0-100000', k using errcode = '22023'; end if;
    nut := nut || jsonb_build_object(k, (v #>> '{}')::numeric);
  end loop;
  if not (nut ? 'kcal') then raise exception 'kalori (kcal) wajib diisi' using errcode = '22023'; end if;
  for k, v in select * from jsonb_each(coalesce(p->'units','{}'::jsonb)) loop
    if k !~ '^[a-z][a-z ]{0,19}$' or jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric not between 1 and 5000 then raise exception 'satuan porsi tidak valid: %', k using errcode = '22023'; end if;
    u := u || jsonb_build_object(k, (v #>> '{}')::numeric);
  end loop;
  select coalesce(array_agg(lower(trim(x))) filter (where trim(x) <> ''), '{}') into al
    from jsonb_array_elements_text(coalesce(p->'aliases','[]'::jsonb)) x;
  if array_length(al,1) > 30 then raise exception 'alias maksimal 30' using errcode = '22023'; end if;
  return query select trim(p->>'name'), al, coalesce(nullif(trim(p->>'unit_default'),''),'porsi'), u, nut,
                      coalesce((p->>'active')::boolean, true), coalesce((p->>'sort_order')::int, 100);
end $$;

create or replace function public.admin_upsert_food(p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare c record; rid uuid;
begin
  if not public.has_permission('food.write') then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into c from public._food_clean(p);
  if p_id is null then
    insert into public.food_catalog (name, aliases, unit_default, units, per100, active, sort_order, updated_by)
      values (c.name, c.aliases, c.unit_default, c.units, c.per100, c.active, c.sort_order, auth.uid()) returning id into rid;
    perform public._audit(auth.uid(), 'food.create', c.name, '{}'::jsonb);
  else
    update public.food_catalog set name = c.name, aliases = c.aliases, unit_default = c.unit_default, units = c.units, per100 = c.per100,
      active = c.active, sort_order = c.sort_order, updated_at = now(), updated_by = auth.uid()
      where id = p_id returning id into rid;
    if rid is null then raise exception 'makanan tidak ditemukan' using errcode = 'P0002'; end if;
    perform public._audit(auth.uid(), 'food.update', c.name, '{}'::jsonb);
  end if;
  return rid;
exception when unique_violation then raise exception 'nama makanan sudah ada' using errcode = '22023';
end $$;

create or replace function public.admin_delete_food(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare nm text;
begin
  if not public.has_permission('food.write') then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.food_catalog where id = p_id returning name into nm;
  if nm is null then raise exception 'makanan tidak ditemukan' using errcode = 'P0002'; end if;
  perform public._audit(auth.uid(), 'food.delete', nm, '{}'::jsonb);
end $$;

-- Impor massal (mis. daftar bawaan ±130 makanan). Baris yang salah dilaporkan, baris lain tetap masuk.
create or replace function public.admin_import_food_catalog(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb; i int := 0; ins int := 0; upd int := 0; errs jsonb := '[]'::jsonb; c record; existed boolean;
begin
  if not public.has_permission('food.write') then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'data harus daftar' using errcode = '22023'; end if;
  if jsonb_array_length(p_rows) > 500 then raise exception 'maksimal 500 baris per impor' using errcode = '22023'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    i := i + 1;
    begin
      select * into c from public._food_clean(r);
      existed := exists (select 1 from public.food_catalog where name = c.name);
      insert into public.food_catalog (name, aliases, unit_default, units, per100, active, sort_order, updated_by)
        values (c.name, c.aliases, c.unit_default, c.units, c.per100, c.active, c.sort_order, auth.uid())
      on conflict (name) do update set aliases = excluded.aliases, unit_default = excluded.unit_default, units = excluded.units,
        per100 = excluded.per100, active = excluded.active, sort_order = excluded.sort_order, updated_at = now(), updated_by = auth.uid();
      if existed then upd := upd + 1; else ins := ins + 1; end if;
    exception when others then
      errs := errs || jsonb_build_array(jsonb_build_object('row', i, 'message', sqlerrm));
    end;
  end loop;
  perform public._audit(auth.uid(), 'food.import', null, jsonb_build_object('inserted', ins, 'updated', upd, 'errors', jsonb_array_length(errs)));
  return jsonb_build_object('inserted', ins, 'updated', upd, 'errors', errs);
end $$;

-- ---------- Baca untuk aplikasi pengguna (tanpa data pribadi; hanya konfigurasi) ----------
create or replace function public.food_config_get() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'meal_types', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'label', label) order by sort_order)
                              from public.food_meal_types where active), '[]'::jsonb),
    'nutrients',  coalesce((select jsonb_agg(jsonb_build_object('key', key, 'label', label, 'unit', unit, 'core', core) order by sort_order)
                              from public.food_nutrients where active), '[]'::jsonb))
$$;

-- ---------- RLS dan hak ----------
alter table public.food_meal_types enable row level security;
alter table public.food_nutrients  enable row level security;
alter table public.food_catalog    enable row level security;

drop policy if exists fmt_read on public.food_meal_types;
create policy fmt_read on public.food_meal_types for select to anon, authenticated using (active or public.has_permission('food.read'));
drop policy if exists fnut_read on public.food_nutrients;
create policy fnut_read on public.food_nutrients for select to anon, authenticated using (active or public.has_permission('food.read'));
drop policy if exists fcat_read on public.food_catalog;
create policy fcat_read on public.food_catalog for select to authenticated using (active or public.has_permission('food.read'));

revoke all on public.food_meal_types, public.food_nutrients, public.food_catalog from anon, authenticated;
grant select on public.food_meal_types, public.food_nutrients to anon, authenticated;
grant select on public.food_catalog to authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'all_permissions()',
    'admin_upsert_meal_type(text,text,integer,boolean)','admin_upsert_nutrient(text,text,text,integer,boolean)',
    '_food_clean(jsonb)','admin_upsert_food(uuid,jsonb)','admin_delete_food(uuid)','admin_import_food_catalog(jsonb)',
    'food_config_get()']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke all on function public._food_clean(jsonb) from authenticated;
