-- ============================================================================
-- 005 - Hub akun + Food Log (pasangan bisa saling melihat, hanya pemilik yang boleh mengubah)
-- Jalankan di Supabase: SQL Editor -> New query -> tempel semua -> Run. Aman diulang.
-- Hanya MENAMBAH objek baru. Tidak menyentuh journal_data, profiles, atau tabel admin.
-- ============================================================================

-- ---------- Akun hub (tabel "users" untuk modul Food Log) ----------
create table if not exists public.hub_accounts (
  user_id          uuid primary key references auth.users(id) on delete cascade,
  display_name     text check (display_name is null or char_length(display_name) between 1 and 30),
  daily_kcal_target int not null default 2000 check (daily_kcal_target between 500 and 10000),
  partner_id       uuid references auth.users(id) on delete set null,
  wa_number        text unique check (wa_number is null or wa_number ~ '^[0-9]{8,15}$'),
  wa_link_code     text check (wa_link_code is null or wa_link_code ~ '^[0-9]{6}$'),
  wa_link_expires  timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (partner_id is null or partner_id <> user_id)
);
create index if not exists hub_accounts_partner_idx on public.hub_accounts (partner_id);
create index if not exists hub_accounts_code_idx on public.hub_accounts (wa_link_code) where wa_link_code is not null;

-- ---------- Food Log: 1 food_logs = 1 waktu makan, banyak food_items ----------
create table if not exists public.food_logs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  date         date not null,
  meal_type    text not null check (meal_type in ('breakfast','lunch','dinner','snack')),
  photo_url    text check (photo_url is null or char_length(photo_url) <= 300),
  notes        text check (notes is null or char_length(notes) <= 500),
  source       text not null default 'app' check (source in ('whatsapp','manual','app')),
  needs_review boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, date, meal_type)
);
create index if not exists food_logs_user_date_idx on public.food_logs (user_id, date);

create table if not exists public.food_items (
  id           uuid primary key default gen_random_uuid(),
  log_id       uuid not null references public.food_logs(id) on delete cascade,
  food_name    text not null check (char_length(food_name) between 1 and 120),
  portion      text check (portion is null or char_length(portion) <= 60),
  qty          numeric check (qty is null or (qty > 0 and qty <= 5000)),
  unit         text check (unit is null or char_length(unit) <= 20),
  calories     int not null default 0 check (calories between 0 and 20000),
  protein      numeric check (protein is null or protein between 0 and 2000),
  carbs        numeric check (carbs is null or carbs between 0 and 2000),
  fat          numeric check (fat is null or fat between 0 and 2000),
  notes        text check (notes is null or char_length(notes) <= 200),
  needs_review boolean not null default false,
  sort_order   int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists food_items_log_idx on public.food_items (log_id);

-- Pesan WhatsApp yang sudah diproses (mencegah pesan ganda saat Meta mengirim ulang). Hanya server yang boleh mengakses.
create table if not exists public.wa_messages (
  message_id text primary key,
  wa_number  text not null,
  created_at timestamptz not null default now()
);
create index if not exists wa_messages_number_idx on public.wa_messages (wa_number, created_at desc);

-- ---------- Pemicu ----------
create or replace function public.foodlog_touch() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists touch_hub_accounts on public.hub_accounts;
create trigger touch_hub_accounts before update on public.hub_accounts for each row execute function public.foodlog_touch();
drop trigger if exists touch_food_logs on public.food_logs;
create trigger touch_food_logs before update on public.food_logs for each row execute function public.foodlog_touch();
drop trigger if exists touch_food_items on public.food_items;
create trigger touch_food_items before update on public.food_items for each row execute function public.foodlog_touch();

-- Mengubah item ikut memperbarui waktu ubah catatannya.
create or replace function public.foodlog_bump_parent() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.food_logs set updated_at = now() where id = coalesce(new.log_id, old.log_id);
  return null;
end $$;
revoke all on function public.foodlog_bump_parent() from public, anon, authenticated;
drop trigger if exists bump_food_logs on public.food_items;
create trigger bump_food_logs after insert or update or delete on public.food_items for each row execute function public.foodlog_bump_parent();

-- Akun hub dibuat otomatis untuk pengguna baru. TIDAK boleh membuat pendaftaran gagal, jadi galat ditelan.
create or replace function public.hub_handle_new_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    insert into public.hub_accounts (user_id, display_name)
    values (new.id, nullif(left(split_part(coalesce(new.email, ''), '@', 1), 30), ''))
    on conflict (user_id) do nothing;
  exception when others then
    null;
  end;
  return new;
end $$;
revoke all on function public.hub_handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_hub on auth.users;
create trigger on_auth_user_created_hub after insert on auth.users for each row execute function public.hub_handle_new_user();

-- Akun yang sudah ada
insert into public.hub_accounts (user_id, display_name)
select id, nullif(left(split_part(coalesce(email, ''), '@', 1), 30), '') from auth.users
on conflict (user_id) do nothing;

-- ---------- Pasangan: saling melihat HANYA jika kedua pihak saling menghubungkan ----------
create or replace function public.is_my_partner(p_uid uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(auth.uid() is not null and p_uid is not null and exists (
    select 1
    from public.hub_accounts me
    join public.hub_accounts them on them.user_id = me.partner_id
    where me.user_id = auth.uid() and them.user_id = p_uid and them.partner_id = me.user_id
  ), false)
$$;

create or replace function public.set_partner_by_email(p_email text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid; target uuid;
begin
  uid := auth.uid();
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_email is null or btrim(p_email) = '' then
    update public.hub_accounts set partner_id = null where user_id = uid;
    return;
  end if;
  select id into target from auth.users where lower(email) = lower(btrim(p_email)) and id <> uid limit 1;
  -- Jawaban sama baik email ditemukan maupun tidak, supaya tidak bisa dipakai untuk menebak email terdaftar.
  insert into public.hub_accounts (user_id, partner_id) values (uid, target)
    on conflict (user_id) do update set partner_id = excluded.partner_id;
end $$;

create or replace function public.partner_status() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); me public.hub_accounts; them public.hub_accounts; mail text;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into me from public.hub_accounts where user_id = uid;
  if not found or me.partner_id is null then return jsonb_build_object('status', 'none'); end if;
  select * into them from public.hub_accounts where user_id = me.partner_id;
  select lower(email) into mail from auth.users where id = me.partner_id;
  if found and them.partner_id = uid then
    return jsonb_build_object('status', 'linked', 'name', coalesce(them.display_name, split_part(mail, '@', 1)), 'email', mail, 'daily_kcal_target', them.daily_kcal_target);
  end if;
  return jsonb_build_object('status', 'pending', 'email', mail);
end $$;

-- ---------- Tautan WhatsApp ----------
create or replace function public.create_wa_link_code() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := auth.uid(); code text; tries int := 0; exp timestamptz := now() + interval '10 minutes';
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  loop
    code := lpad((floor(random() * 1000000))::int::text, 6, '0');
    exit when not exists (select 1 from public.hub_accounts where wa_link_code = code and wa_link_expires > now());
    tries := tries + 1;
    if tries > 20 then raise exception 'coba lagi' using errcode = '55000'; end if;
  end loop;
  insert into public.hub_accounts (user_id, wa_link_code, wa_link_expires) values (uid, code, exp)
    on conflict (user_id) do update set wa_link_code = excluded.wa_link_code, wa_link_expires = excluded.wa_link_expires;
  return jsonb_build_object('code', code, 'expires_at', exp);
end $$;

create or replace function public.unlink_whatsapp() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.hub_accounts set wa_number = null, wa_link_code = null, wa_link_expires = null where user_id = auth.uid();
end $$;

-- ---------- RLS ----------
alter table public.hub_accounts enable row level security;
alter table public.food_logs    enable row level security;
alter table public.food_items   enable row level security;
alter table public.wa_messages  enable row level security;

drop policy if exists hub_self_read   on public.hub_accounts;
drop policy if exists hub_self_update on public.hub_accounts;
create policy hub_self_read   on public.hub_accounts for select to authenticated using (user_id = auth.uid());
create policy hub_self_update on public.hub_accounts for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists logs_read   on public.food_logs;
drop policy if exists logs_insert on public.food_logs;
drop policy if exists logs_update on public.food_logs;
drop policy if exists logs_delete on public.food_logs;
create policy logs_read   on public.food_logs for select to authenticated using (user_id = auth.uid() or public.is_my_partner(user_id));
create policy logs_insert on public.food_logs for insert to authenticated with check (user_id = auth.uid());
create policy logs_update on public.food_logs for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy logs_delete on public.food_logs for delete to authenticated using (user_id = auth.uid());

drop policy if exists items_read   on public.food_items;
drop policy if exists items_insert on public.food_items;
drop policy if exists items_update on public.food_items;
drop policy if exists items_delete on public.food_items;
create policy items_read on public.food_items for select to authenticated using (
  exists (select 1 from public.food_logs l where l.id = log_id and (l.user_id = auth.uid() or public.is_my_partner(l.user_id))));
create policy items_insert on public.food_items for insert to authenticated with check (
  exists (select 1 from public.food_logs l where l.id = log_id and l.user_id = auth.uid()));
create policy items_update on public.food_items for update to authenticated
  using (exists (select 1 from public.food_logs l where l.id = log_id and l.user_id = auth.uid()))
  with check (exists (select 1 from public.food_logs l where l.id = log_id and l.user_id = auth.uid()));
create policy items_delete on public.food_items for delete to authenticated using (
  exists (select 1 from public.food_logs l where l.id = log_id and l.user_id = auth.uid()));
-- wa_messages: tanpa kebijakan = tidak ada akses lewat API publik (hanya kunci service di server)

-- ---------- Hak tabel ----------
revoke all on public.hub_accounts, public.food_logs, public.food_items, public.wa_messages from anon, authenticated;
grant select on public.hub_accounts to authenticated;
-- Pengguna hanya boleh mengubah nama dan target kalori. Pasangan dan nomor WhatsApp hanya lewat fungsi di bawah.
grant update (display_name, daily_kcal_target) on public.hub_accounts to authenticated;
grant select, insert, update, delete on public.food_logs, public.food_items to authenticated;

-- ---------- Hak fungsi ----------
do $$
declare f text;
begin
  foreach f in array array['is_my_partner(uuid)','set_partner_by_email(text)','partner_status()','create_wa_link_code()','unlink_whatsapp()']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------- Penyimpanan foto (bucket privat; akses hanya lewat server dengan tautan bertanda tangan) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('food-photos', 'food-photos', false, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
