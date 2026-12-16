-- 016: rapikan form harian, tambah minuman lain dan fase haid (opsional),
-- kondisi kesehatan (dianalisis di rapor), dan pengaturan rapor.

-- 1) Urutan form harian: makan, minum, tidur, aktivitas, perasaan, kebiasaan, catatan.
do $$
declare
  m record;
  order_keys text[] := array['pagi','siang','sore_malam','lainnya','minuman','air',
    'tidur_malam','tidur_siang','olahraga','mood','energi','bab','gula','gorengan','sayur','fase_haid','catatan'];
  k text;
  obj jsonb;
  out jsonb := '[]'::jsonb;
  f jsonb;
begin
  select * into m from public.custom_modules where key = 'harian' limit 1;
  if not found then
    raise notice 'modul harian belum ada, urutan form tidak diubah';
    return;
  end if;
  foreach k in array order_keys loop
    if k = 'minuman' then
      obj := jsonb_build_object('key', 'minuman', 'label', 'Minuman lain (es, jus, kopi, teh)', 'type', 'textarea');
    elsif k = 'fase_haid' then
      obj := jsonb_build_object('key', 'fase_haid', 'label', 'Fase haid (opsional)', 'type', 'text');
    else
      select x into obj from jsonb_array_elements(m.fields) x where x->>'key' = k limit 1;
      if obj is null then continue; end if;
      if k = 'air' then obj := jsonb_set(obj, '{label}', '"Air putih (gelas)"'); end if;
    end if;
    out := out || jsonb_build_array(obj);
  end loop;
  -- kolom buatan admin yang tidak ada di urutan ini tetap dipertahankan di belakang
  for f in select x from jsonb_array_elements(m.fields) x loop
    if not ((f->>'key') = any(order_keys)) then out := out || jsonb_build_array(f); end if;
  end loop;
  update public.custom_modules set fields = out where id = m.id;
end $$;

-- 2) Kondisi kesehatan milik sendiri (tidak terlihat oleh pasangan).
create table if not exists public.user_conditions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);
alter table public.user_conditions enable row level security;
drop policy if exists "kondisi milik sendiri" on public.user_conditions;
create policy "kondisi milik sendiri" on public.user_conditions
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.user_conditions from anon;
grant select, insert, update, delete on public.user_conditions to authenticated;

-- 3) Pengaturan rapor: fase haid ditampilkan atau tidak (default mati, hanya pemiliknya).
create table if not exists public.rapor_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  show_cycle boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.rapor_settings enable row level security;
drop policy if exists "pengaturan rapor milik sendiri" on public.rapor_settings;
create policy "pengaturan rapor milik sendiri" on public.rapor_settings
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.rapor_settings from anon;
grant select, insert, update, delete on public.rapor_settings to authenticated;
