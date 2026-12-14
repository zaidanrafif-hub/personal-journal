-- 010: rapor tersimpan (harian, mingguan, bulanan) + akses pasangan.
-- Aman diulang. Hanya membaca rapor; penulisan dilakukan server dengan kunci service.

create table if not exists public.rapor_snapshots (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  period_type  text not null check (period_type in ('day', 'week', 'month')),
  period_start date not null,
  period_end   date not null,
  rapor        jsonb not null,
  created_at   timestamptz not null default now(),
  unique (user_id, period_type, period_start)
);

alter table public.rapor_snapshots enable row level security;

drop policy if exists rs_read on public.rapor_snapshots;
create policy rs_read on public.rapor_snapshots for select to authenticated
  using (user_id = auth.uid() or public.is_my_partner(user_id));

revoke all on public.rapor_snapshots from anon, authenticated;
grant select on public.rapor_snapshots to authenticated;
