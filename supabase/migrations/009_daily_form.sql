-- 009: form harian untuk semua akun + jenis kolom baru (pilihan, skala, hitungan)
-- + pengaturan kolom per orang (sembunyikan dan urutan). Aman diulang.
-- Tidak menyentuh tabel Keuangan maupun catatan makan (food_logs).

-- ---------- 1. Jenis kolom baru ----------

create or replace function public._custom_clean(p jsonb) returns table (key text, name text, icon text, template text, fields jsonb, active boolean, sort_order int)
language plpgsql immutable set search_path = public, pg_temp as $$
declare f jsonb; fk text; ft text; seen text[] := '{}'; out_fields jsonb := '[]'::jsonb;
  opts jsonb; mn int; mx int;
begin
  key := lower(trim(coalesce(p->>'key', '')));
  if key !~ '^[a-z][a-z0-9_]{2,31}$' then
    raise exception 'kunci modul harus huruf kecil, angka, atau _ (3-32 karakter)' using errcode = '22023';
  end if;
  name := trim(coalesce(p->>'name', ''));
  if char_length(name) not between 2 and 60 then raise exception 'nama modul 2-60 karakter' using errcode = '22023'; end if;
  icon := coalesce(nullif(trim(p->>'icon'), ''), 'check');
  if icon !~ '^[a-z][a-z0-9-]{1,30}$' then raise exception 'ikon tidak valid' using errcode = '22023'; end if;
  template := coalesce(p->>'template', '');
  if template not in ('checklist', 'daily_note', 'recap') then
    raise exception 'template harus checklist, daily_note, atau recap' using errcode = '22023';
  end if;
  fields := coalesce(p->'fields', '[]'::jsonb);
  if jsonb_typeof(fields) <> 'array' or jsonb_array_length(fields) > 30 then
    raise exception 'daftar kolom harus berupa daftar, maksimal 30' using errcode = '22023';
  end if;
  for f in select * from jsonb_array_elements(fields) loop
    fk := lower(trim(coalesce(f->>'key', '')));
    ft := coalesce(f->>'type', 'text');
    if fk !~ '^[a-z][a-z0-9_]{1,31}$' then raise exception 'kunci kolom tidak valid' using errcode = '22023'; end if;
    if fk = any(seen) then raise exception 'kunci kolom duplikat: %', fk using errcode = '22023'; end if;
    seen := seen || fk;
    if ft not in ('text', 'number', 'check', 'textarea', 'choice', 'scale', 'count') then
      raise exception 'jenis kolom tidak dikenal: %', ft using errcode = '22023';
    end if;
    if char_length(trim(coalesce(f->>'label', ''))) not between 1 and 60 then
      raise exception 'label kolom 1-60 karakter' using errcode = '22023';
    end if;
    if ft = 'choice' then
      opts := coalesce(f->'options', '[]'::jsonb);
      if jsonb_typeof(opts) <> 'array' or jsonb_array_length(opts) not between 2 and 6 then
        raise exception 'kolom pilihan % butuh 2-6 pilihan', fk using errcode = '22023';
      end if;
      if exists (select 1 from jsonb_array_elements(opts) o where jsonb_typeof(o) <> 'string' or char_length(trim(o #>> '{}')) not between 1 and 20) then
        raise exception 'pilihan kolom % harus teks 1-20 karakter', fk using errcode = '22023';
      end if;
    end if;
    if ft in ('scale', 'count') then
      mn := coalesce((f->>'min')::int, case when ft = 'scale' then 1 else 0 end);
      mx := coalesce((f->>'max')::int, case when ft = 'scale' then 5 else 50 end);
      if ft = 'scale' and (mn < 0 or mx > 10 or mn >= mx) then
        raise exception 'skala kolom % harus 0-10 dan min < max', fk using errcode = '22023';
      end if;
      if ft = 'count' and (mn < 0 or mx > 999 or mn >= mx) then
        raise exception 'hitungan kolom % harus 0-999 dan min < max', fk using errcode = '22023';
      end if;
      if char_length(coalesce(f->>'unit', '')) > 12 then
        raise exception 'satuan kolom % maksimal 12 karakter', fk using errcode = '22023';
      end if;
    end if;
    out_fields := out_fields || jsonb_build_array(f);
  end loop;
  active := coalesce((p->>'active')::boolean, true);
  sort_order := coalesce((p->>'sort_order')::int, 100);
  fields := out_fields;
  return next;
end $$;

-- Pengisian: nilai harus sesuai jenis kolom. Kolom yang tidak didefinisikan dibuang.
create or replace function public.custom_entry_save(p_module_id uuid, p_date date, p_data jsonb) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare m record; rid uuid; k text; v jsonb; fobj jsonb; ft text; allowed jsonb := '{}'::jsonb;
  mn numeric; mx numeric;
begin
  if auth.uid() is null then raise exception 'harus masuk' using errcode = '42501'; end if;
  select * into m from public.custom_modules where id = p_module_id and active;
  if not found then raise exception 'modul tidak aktif atau tidak ditemukan' using errcode = 'P0002'; end if;
  if jsonb_typeof(coalesce(p_data, '{}'::jsonb)) <> 'object' then raise exception 'data tidak valid' using errcode = '22023'; end if;
  for k, v in select * from jsonb_each(coalesce(p_data, '{}'::jsonb)) loop
    select f into fobj from jsonb_array_elements(m.fields) f where f->>'key' = k limit 1;
    if fobj is null then continue; end if;
    ft := coalesce(fobj->>'type', 'text');
    if v = 'null'::jsonb then allowed := allowed || jsonb_build_object(k, v); continue; end if;
    if ft = 'check' and jsonb_typeof(v) <> 'boolean' then raise exception 'kolom % harus centang', k using errcode = '22023'; end if;
    if ft = 'number' and jsonb_typeof(v) <> 'number' then raise exception 'kolom % harus angka', k using errcode = '22023'; end if;
    if ft in ('text', 'textarea') then
      if jsonb_typeof(v) <> 'string' then raise exception 'kolom % harus teks', k using errcode = '22023'; end if;
      if char_length(v #>> '{}') > 2000 then raise exception 'teks kolom % terlalu panjang', k using errcode = '22023'; end if;
    end if;
    if ft = 'choice' then
      if jsonb_typeof(v) <> 'string' or not (fobj->'options' ? (v #>> '{}')) then
        raise exception 'pilihan kolom % tidak dikenal', k using errcode = '22023';
      end if;
    end if;
    if ft in ('scale', 'count') then
      if jsonb_typeof(v) <> 'number' then raise exception 'kolom % harus angka', k using errcode = '22023'; end if;
      mn := coalesce((fobj->>'min')::numeric, case when ft = 'scale' then 1 else 0 end);
      mx := coalesce((fobj->>'max')::numeric, case when ft = 'scale' then 5 else 50 end);
      if (v #>> '{}')::numeric < mn or (v #>> '{}')::numeric > mx or (v #>> '{}')::numeric <> trunc((v #>> '{}')::numeric) then
        raise exception 'kolom % harus bilangan bulat %-%', k, mn, mx using errcode = '22023';
      end if;
    end if;
    allowed := allowed || jsonb_build_object(k, v);
  end loop;
  insert into public.custom_module_entries (module_id, user_id, entry_date, data)
  values (p_module_id, auth.uid(), p_date, allowed)
  on conflict (module_id, user_id, entry_date)
  do update set data = excluded.data, updated_at = now()
  returning id into rid;
  return rid;
end $$;

-- ---------- 2. Pengaturan kolom per orang ----------

create table if not exists public.custom_module_prefs (
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  module_id   uuid not null references public.custom_modules(id) on delete cascade,
  hidden_keys text[] not null default '{}',
  key_order   text[] not null default '{}',
  updated_at  timestamptz not null default now(),
  primary key (user_id, module_id)
);

alter table public.custom_module_prefs enable row level security;
drop policy if exists cmp_own on public.custom_module_prefs;
create policy cmp_own on public.custom_module_prefs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.custom_module_prefs from anon, authenticated;
grant select, insert, update, delete on public.custom_module_prefs to authenticated;

create or replace function public.custom_pref_save(p_module_id uuid, p_hidden text[], p_order text[]) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'harus masuk' using errcode = '42501'; end if;
  if not exists (select 1 from public.custom_modules where id = p_module_id and active) then
    raise exception 'modul tidak aktif atau tidak ditemukan' using errcode = 'P0002';
  end if;
  insert into public.custom_module_prefs (user_id, module_id, hidden_keys, key_order, updated_at)
  values (auth.uid(), p_module_id, coalesce(p_hidden, '{}'), coalesce(p_order, '{}'), now())
  on conflict (user_id, module_id)
  do update set hidden_keys = excluded.hidden_keys, key_order = excluded.key_order, updated_at = now();
end $$;

-- Daftar modul sekarang ikut membawa pengaturan kolom milik pengguna yang sedang masuk.
create or replace function public.custom_modules_list() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id, 'key', m.key, 'name', m.name, 'icon', m.icon,
    'template', m.template, 'fields', m.fields, 'sort_order', m.sort_order,
    'hidden', coalesce(p.hidden_keys, '{}'), 'order', coalesce(p.key_order, '{}')
  ) order by m.sort_order, m.name), '[]'::jsonb)
  from public.custom_modules m
  left join public.custom_module_prefs p on p.module_id = m.id and p.user_id = auth.uid()
  where m.active and auth.uid() is not null
$$;

-- ---------- 3. Form harian default (untuk semua akun) ----------

insert into public.custom_modules (key, name, icon, template, fields, active, sort_order)
values ('harian', 'Form harian', 'sun', 'daily_note', '[
  {"key":"pagi","label":"Pagi","type":"textarea"},
  {"key":"siang","label":"Siang","type":"textarea"},
  {"key":"sore_malam","label":"Sore/Malam","type":"textarea"},
  {"key":"lainnya","label":"Lainnya","type":"textarea"},
  {"key":"tidur_malam","label":"Tidur malam","type":"text"},
  {"key":"tidur_siang","label":"Tidur siang","type":"text"},
  {"key":"olahraga","label":"Olahraga","type":"text"},
  {"key":"air","label":"💧 Air putih","type":"count","min":0,"max":20,"unit":"gelas"},
  {"key":"mood","label":"😊 Mood","type":"text"},
  {"key":"energi","label":"⚡ Energi","type":"scale","min":1,"max":5},
  {"key":"bab","label":"💩 BAB","type":"text"},
  {"key":"gula","label":"🍬 Gula","type":"choice","options":["0","1","2"]},
  {"key":"gorengan","label":"🍟 Gorengan","type":"choice","options":["0","1","2"]},
  {"key":"sayur","label":"🥦 Sayur & Buah","type":"text"},
  {"key":"catatan","label":"Catatan","type":"textarea"}
]'::jsonb, true, 5)
on conflict (key) do nothing;

revoke all on function public.custom_pref_save(uuid, text[], text[]) from public, anon;
grant execute on function public.custom_pref_save(uuid, text[], text[]) to authenticated;
revoke all on function public.custom_modules_list() from public, anon;
grant execute on function public.custom_modules_list() to authenticated;
revoke all on function public.custom_entry_save(uuid, date, jsonb) from public, anon;
grant execute on function public.custom_entry_save(uuid, date, jsonb) to authenticated;
