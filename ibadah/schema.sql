-- Modul Ibadah v1: tabel sendiri (awalan ibadah_), RLS aktif, hanya pemilik yang bisa membaca dan menulis.
-- Aman dijalankan ulang (if not exists / drop policy if exists).

create table if not exists public.ibadah_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  label text not null check (char_length(label) between 1 and 80),
  sort integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.ibadah_logs (
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  day date not null,
  item_id uuid not null references public.ibadah_items(id) on delete cascade,
  done boolean not null default false,
  note text not null default '' check (char_length(note) <= 500),
  updated_at timestamptz not null default now(),
  primary key (user_id, day, item_id)
);

create index if not exists ibadah_logs_user_day on public.ibadah_logs (user_id, day);

alter table public.ibadah_items enable row level security;
alter table public.ibadah_logs enable row level security;
revoke all on public.ibadah_items from anon;
revoke all on public.ibadah_logs from anon;

drop policy if exists ibadah_items_owner on public.ibadah_items;
create policy ibadah_items_owner on public.ibadah_items
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists ibadah_logs_owner on public.ibadah_logs;
create policy ibadah_logs_owner on public.ibadah_logs
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.ibadah_items i where i.id = item_id and i.user_id = auth.uid())
  );
