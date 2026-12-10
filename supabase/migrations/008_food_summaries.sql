-- 008: ringkasan mingguan dan bulanan Food Log.
-- Dibuat oleh server (cron) dengan kunci service. Pemilik dan pasangan hanya bisa membaca.
-- Aman diulang. Tidak mengubah tabel makanan atau Keuangan.

create table if not exists public.food_summaries (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  period_type   text not null check (period_type in ('week', 'month')),
  period_start  date not null,
  period_end    date not null,
  stats         jsonb not null default '{}'::jsonb,
  summary_text  text not null check (char_length(summary_text) <= 1500),
  highlights    jsonb not null default '[]'::jsonb,
  suggestions   jsonb not null default '[]'::jsonb,
  source        text not null default 'angka' check (source in ('ai', 'angka')),
  created_at    timestamptz not null default now(),
  unique (user_id, period_type, period_start),
  check (period_end >= period_start)
);

create index if not exists food_summaries_user_idx on public.food_summaries (user_id, period_start desc);

alter table public.food_summaries enable row level security;

drop policy if exists fs_read on public.food_summaries;
create policy fs_read on public.food_summaries for select to authenticated
  using (user_id = auth.uid() or public.is_my_partner(user_id));

revoke all on public.food_summaries from anon, authenticated;
grant select on public.food_summaries to authenticated;
-- Tidak ada izin tulis untuk pengguna. Penulisan hanya lewat kunci service di server.
