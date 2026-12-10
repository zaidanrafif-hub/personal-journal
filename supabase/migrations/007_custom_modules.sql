-- 007: modul buatan admin dari template (checklist, catatan harian, rekap).
-- Aman diulang. Tidak menyentuh tabel Keuangan maupun catatan Food Log.

create table if not exists public.custom_modules (
  id          uuid primary key default gen_random_uuid(),
  key         text not null unique,
  name        text not null,
  icon        text not null default 'check',
  template    text not null,
  fields      jsonb not null default '[]'::jsonb,
  active      boolean not null default true,
  sort_order  int not null default 100,
  created_by  uuid references auth.users(id) on delete set null,
  updated_at  timestamptz not null default now(),
  constraint custom_modules_key_chk check (key ~ '^[a-z][a-z0-9_]{2,31}$'),
  constraint custom_modules_template_chk check (template in ('checklist', 'daily_note', 'recap'))
);

create table if not exists public.custom_module_entries (
  id          uuid primary key default gen_random_uuid(),
  module_id   uuid not null references public.custom_modules(id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entry_date  date not null,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  unique (module_id, user_id, entry_date)
);

create index if not exists custom_module_entries_user_idx on public.custom_module_entries (user_id, entry_date);

-- Catatan: izin custom.read dan custom.write harus ditambahkan ke daftar all_permissions()
-- dari 004_platform.sql. Jangan menulis ulang daftar itu dari ingatan (lihat catatan di chat).

-- ---------- Admin: definisi modul ----------

create or replace function public._custom_clean(p jsonb) returns table (key text, name text, icon text, template text, fields jsonb, active boolean, sort_order int)
language plpgsql immutable set search_path = public, pg_temp as $$
declare f jsonb; fk text; ft text; seen text[] := '{}';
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
    if ft not in ('text', 'number', 'check', 'textarea') then
      raise exception 'jenis kolom tidak dikenal: %', ft using errcode = '22023';
    end if;
    if char_length(trim(coalesce(f->>'label', ''))) not between 1 and 60 then
      raise exception 'label kolom 1-60 karakter' using errcode = '22023';
    end if;
  end loop;
  active := coalesce((p->>'active')::boolean, true);
  sort_order := coalesce((p->>'sort_order')::int, 100);
  return next;
end $$;

create or replace function public.admin_upsert_custom_module(p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare c record; rid uuid;
begin
  if not public.has_permission('custom.write') then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into c from public._custom_clean(p);
  if p_id is null then
    insert into public.custom_modules (key, name, icon, template, fields, active, sort_order, created_by)
    values (c.key, c.name, c.icon, c.template, c.fields, c.active, c.sort_order, auth.uid())
    returning id into rid;
  else
    update public.custom_modules set key = c.key, name = c.name, icon = c.icon, template = c.template,
      fields = c.fields, active = c.active, sort_order = c.sort_order, updated_at = now()
    where id = p_id returning id into rid;
    if rid is null then raise exception 'modul tidak ditemukan' using errcode = 'P0002'; end if;
  end if;
  perform public._audit(auth.uid(), 'custom.module', c.key, jsonb_build_object('template', c.template, 'active', c.active));
  return rid;
end $$;

create or replace function public.admin_delete_custom_module(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare k text;
begin
  if not public.has_permission('custom.write') then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.custom_modules where id = p_id returning key into k;
  if k is null then raise exception 'modul tidak ditemukan' using errcode = 'P0002'; end if;
  perform public._audit(auth.uid(), 'custom.module.delete', k, '{}'::jsonb);
end $$;

-- ---------- Pengguna: isi modul ----------

create or replace function public.custom_modules_list() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id, 'key', m.key, 'name', m.name, 'icon', m.icon,
    'template', m.template, 'fields', m.fields, 'sort_order', m.sort_order
  ) order by m.sort_order, m.name), '[]'::jsonb)
  from public.custom_modules m
  where m.active and auth.uid() is not null
$$;

create or replace function public.custom_entry_save(p_module_id uuid, p_date date, p_data jsonb) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare m record; rid uuid; k text; v jsonb; ft text; allowed jsonb := '{}'::jsonb;
begin
  if auth.uid() is null then raise exception 'harus masuk' using errcode = '42501'; end if;
  select * into m from public.custom_modules where id = p_module_id and active;
  if not found then raise exception 'modul tidak aktif atau tidak ditemukan' using errcode = 'P0002'; end if;
  if jsonb_typeof(coalesce(p_data, '{}'::jsonb)) <> 'object' then raise exception 'data tidak valid' using errcode = '22023'; end if;
  -- hanya kolom yang didefinisikan modul yang boleh disimpan
  for k, v in select * from jsonb_each(coalesce(p_data, '{}'::jsonb)) loop
    select f->>'type' into ft from jsonb_array_elements(m.fields) f where f->>'key' = k;
    if ft is null then continue; end if;
    if ft = 'check' and jsonb_typeof(v) <> 'boolean' then raise exception 'kolom % harus centang', k using errcode = '22023'; end if;
    if ft = 'number' and jsonb_typeof(v) not in ('number', 'null') then raise exception 'kolom % harus angka', k using errcode = '22023'; end if;
    if ft in ('text', 'textarea') and jsonb_typeof(v) not in ('string', 'null') then raise exception 'kolom % harus teks', k using errcode = '22023'; end if;
    if ft in ('text', 'textarea') and char_length(coalesce(v #>> '{}', '')) > 2000 then raise exception 'teks kolom % terlalu panjang', k using errcode = '22023'; end if;
    allowed := allowed || jsonb_build_object(k, v);
  end loop;
  insert into public.custom_module_entries (module_id, user_id, entry_date, data)
  values (p_module_id, auth.uid(), p_date, allowed)
  on conflict (module_id, user_id, entry_date)
  do update set data = excluded.data, updated_at = now()
  returning id into rid;
  return rid;
end $$;

-- ---------- Keamanan ----------

alter table public.custom_modules enable row level security;
alter table public.custom_module_entries enable row level security;

drop policy if exists cm_read on public.custom_modules;
create policy cm_read on public.custom_modules for select to authenticated
  using (active or public.has_permission('custom.read'));

drop policy if exists cme_own on public.custom_module_entries;
create policy cme_own on public.custom_module_entries for select to authenticated
  using (user_id = auth.uid());

drop policy if exists cme_own_delete on public.custom_module_entries;
create policy cme_own_delete on public.custom_module_entries for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.custom_modules, public.custom_module_entries from anon, authenticated;
grant select on public.custom_modules to authenticated;
grant select, delete on public.custom_module_entries to authenticated;

revoke all on function public.admin_upsert_custom_module(uuid, jsonb) from public, anon;
grant execute on function public.admin_upsert_custom_module(uuid, jsonb) to authenticated;
revoke all on function public.admin_delete_custom_module(uuid) from public, anon;
grant execute on function public.admin_delete_custom_module(uuid) to authenticated;
revoke all on function public.custom_modules_list() from public, anon;
grant execute on function public.custom_modules_list() to authenticated;
revoke all on function public.custom_entry_save(uuid, date, jsonb) from public, anon;
grant execute on function public.custom_entry_save(uuid, date, jsonb) to authenticated;
revoke all on function public._custom_clean(jsonb) from public, anon, authenticated;
