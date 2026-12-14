-- 012: target rapor per pengguna (diatur pemilik akun di halaman Evaluasi).
-- Pemilik bisa membaca dan mengubah targetnya. Pasangan hanya bisa membaca (untuk rapor bersama).
-- Batas nilai di sini harus sama dengan TARGET_LIMITS di lib/rapor.js. Aman diulang.

create table if not exists public.rapor_targets (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  targets    jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.rapor_targets enable row level security;

drop policy if exists rapor_targets_read on public.rapor_targets;
create policy rapor_targets_read on public.rapor_targets for select
  using (user_id = auth.uid() or public.is_my_partner(user_id));

revoke all on public.rapor_targets from anon, authenticated;
grant select on public.rapor_targets to authenticated;

create or replace function public.rapor_targets_save(p_targets jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  k text;
  v jsonb;
  n numeric;
  clean jsonb := '{}'::jsonb;
  lim jsonb := '{"veg_portions":[1,10],"sweet_max":[0,2],"fried_max":[0,2],"protein_kinds":[1,10],"sleep_min":[0,12],"sleep_max":[0,14],"activity_days":[0,7],"water_l":[0.5,6]}'::jsonb;
begin
  if uid is null then
    raise exception 'Harus masuk dulu.' using errcode = '42501';
  end if;
  if p_targets is null or jsonb_typeof(p_targets) <> 'object' then
    raise exception 'Target tidak valid.' using errcode = '22023';
  end if;
  for k, v in select key, value from jsonb_each(p_targets) loop
    if not (lim ? k) then
      raise exception 'Target tidak dikenal: %', k using errcode = '22023';
    end if;
    if jsonb_typeof(v) <> 'number' then
      raise exception 'Target % harus angka.', k using errcode = '22023';
    end if;
    n := (v #>> '{}')::numeric;
    if n < (lim -> k ->> 0)::numeric or n > (lim -> k ->> 1)::numeric then
      raise exception 'Target % di luar batas.', k using errcode = '22023';
    end if;
    clean := clean || jsonb_build_object(k, n);
  end loop;

  insert into public.rapor_targets (user_id, targets, updated_at)
  values (uid, clean, now())
  on conflict (user_id) do update set targets = excluded.targets, updated_at = now();

  return clean;
end;
$$;

revoke all on function public.rapor_targets_save(jsonb) from public, anon;
grant execute on function public.rapor_targets_save(jsonb) to authenticated;
