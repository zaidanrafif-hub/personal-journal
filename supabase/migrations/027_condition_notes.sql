-- 027: info per kondisi kesehatan, dibuat AI sekali lalu disimpan (tidak dibuat ulang setiap buka rapor).
-- Hanya pemiliknya yang bisa membaca dan mengubah. Bukan diagnosis; isinya informasi umum.
create table if not exists public.condition_notes (
  user_id    uuid not null references auth.users(id) on delete cascade,
  cond_key   text not null check (char_length(cond_key) between 1 and 80),
  name       text not null check (char_length(name) between 1 and 80),
  info       jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, cond_key)
);

alter table public.condition_notes enable row level security;
drop policy if exists "info kondisi milik sendiri" on public.condition_notes;
create policy "info kondisi milik sendiri" on public.condition_notes
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.condition_notes from anon;
grant select, insert, update, delete on public.condition_notes to authenticated;
