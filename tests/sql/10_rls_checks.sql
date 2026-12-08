-- Uji aturan akses migrasi 005: siapa boleh melihat/mengubah apa.
-- Dijalankan sebagai superuser; tiap pemeriksaan berpindah peran lewat SET LOCAL ROLE seperti PostgREST.
create schema if not exists t;
grant usage on schema t to public;

create or replace function t.as_user(u uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', u::text, true);
  execute 'set local role authenticated';
end $$;
create or replace function t.as_anon() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', true); execute 'set local role anon'; end $$;
create or replace function t.as_root() returns void language plpgsql as $$ begin execute 'reset role'; end $$;
create or replace function t.fails(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return true; end $$;
create or replace function t.check(ok boolean, name text) returns void language plpgsql as $$
begin
  if ok then raise notice 'LULUS  %', name; else raise exception 'GAGAL  %', name; end if;
end $$;

do $$
declare
  a constant uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  b constant uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  c constant uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  la uuid; lb uuid; n int; st jsonb; code jsonb; ua timestamptz; ub timestamptz; i_a uuid;
begin
  -- pengguna baru setelah migrasi: akun hub dibuat otomatis oleh pemicu
  insert into auth.users (id, email) values (b, 'pasangan@example.com'), (c, 'orang.lain@example.com');
  perform t.check((select count(*) from public.hub_accounts) = 3, 'akun hub: pengguna lama terisi + pengguna baru dibuat otomatis');
  perform t.check((select display_name from public.hub_accounts where user_id = b) = 'pasangan', 'akun hub: nama awal dari email');

  -- ===== A mencatat makan siang =====
  perform t.as_user(a);
  insert into public.food_logs (user_id, date, meal_type, source) values (a, '2026-12-07', 'lunch', 'app') returning id into la;
  insert into public.food_items (log_id, food_name, portion, calories, protein) values (la, 'Nasi Goreng', '1 piring', 550, 12) returning id into i_a;
  perform t.check(t.fails(format($q$insert into public.food_logs (user_id, date, meal_type) values (%L, '2026-12-07', 'dinner')$q$, b)), 'A tidak bisa membuat catatan atas nama B');
  perform t.check(t.fails(format($q$insert into public.food_logs (user_id, date, meal_type) values (%L, '2026-12-07', 'lunch')$q$, a)), 'satu pengguna hanya punya satu catatan per tanggal dan waktu makan (unik)');
  perform t.check(t.fails(format($q$insert into public.food_items (log_id, food_name, calories) values (%L, 'x', 20001)$q$, la)), 'kalori di luar batas ditolak');
  perform t.check(t.fails(format($q$insert into public.food_logs (user_id, date, meal_type) values (%L, '2026-12-07', 'brunch')$q$, a)), 'meal_type tidak valid ditolak');

  -- ===== B mencatat sarapan =====
  perform t.as_user(b);
  insert into public.food_logs (user_id, date, meal_type) values (b, '2026-12-07', 'breakfast') returning id into lb;
  insert into public.food_items (log_id, food_name, calories) values (lb, 'Roti', 160);

  -- ===== belum terhubung: tidak saling melihat =====
  select count(*) into n from public.food_logs where user_id = a;
  perform t.check(n = 0, 'sebelum terhubung: B tidak melihat catatan A');
  select count(*) into n from public.food_items where log_id = la;
  perform t.check(n = 0, 'sebelum terhubung: B tidak melihat item A');

  -- ===== A menghubungkan B (sepihak) =====
  perform t.as_user(a);
  perform public.set_partner_by_email('Pasangan@Example.com');
  st := public.partner_status();
  perform t.check(st->>'status' = 'pending', 'A menghubungkan B saja: status "menunggu"');
  perform t.as_user(b);
  select count(*) into n from public.food_logs where user_id = a;
  perform t.check(n = 0, 'hubungan sepihak: B tetap tidak melihat catatan A');
  perform t.as_user(a);
  select count(*) into n from public.food_logs where user_id = b;
  perform t.check(n = 0, 'hubungan sepihak: A tidak melihat catatan B');

  -- ===== B membalas: saling terhubung =====
  perform t.as_user(b);
  perform public.set_partner_by_email('rafif@example.com');
  st := public.partner_status();
  perform t.check(st->>'status' = 'linked' and st->>'name' = 'rafif', 'saling terhubung: status "terhubung" dengan nama pasangan');
  select count(*) into n from public.food_logs where user_id = a;
  perform t.check(n = 1, 'terhubung: B melihat catatan A');
  select count(*) into n from public.food_items where log_id = la;
  perform t.check(n = 1, 'terhubung: B melihat item A');
  perform t.as_user(a);
  select count(*) into n from public.food_logs where user_id = b;
  perform t.check(n = 1, 'terhubung: A melihat catatan B');

  -- ===== melihat boleh, mengubah tidak =====
  perform t.as_user(b);
  update public.food_logs set notes = 'diretas' where id = la;
  get diagnostics n = row_count;
  perform t.check(n = 0, 'B tidak bisa mengubah catatan A');
  update public.food_items set calories = 1 where id = i_a;
  get diagnostics n = row_count;
  perform t.check(n = 0, 'B tidak bisa mengubah item A');
  delete from public.food_items where id = i_a;
  get diagnostics n = row_count;
  perform t.check(n = 0, 'B tidak bisa menghapus item A');
  delete from public.food_logs where id = la;
  get diagnostics n = row_count;
  perform t.check(n = 0, 'B tidak bisa menghapus catatan A');
  perform t.check(t.fails(format($q$insert into public.food_items (log_id, food_name, calories) values (%L, 'sisipan', 1)$q$, la)), 'B tidak bisa menambah item ke catatan A');
  perform t.check(t.fails(format($q$update public.food_logs set user_id = %L where id = %L$q$, a, lb)), 'B tidak bisa memindahkan catatannya ke akun A');

  -- ===== orang lain tidak melihat apa-apa =====
  perform t.as_user(c);
  select count(*) into n from public.food_logs;
  perform t.check(n = 0, 'C (bukan pasangan) tidak melihat catatan siapa pun');
  select count(*) into n from public.food_items;
  perform t.check(n = 0, 'C tidak melihat item siapa pun');
  -- C menyebut A sebagai pasangan, A tidak membalas: tidak ada akses
  perform public.set_partner_by_email('rafif@example.com');
  select count(*) into n from public.food_logs;
  perform t.check(n = 0, 'C menyebut A pasangan tanpa dibalas: tetap tidak ada akses');

  -- ===== tabel akun hub =====
  perform t.as_user(a);
  select count(*) into n from public.hub_accounts;
  perform t.check(n = 1, 'A hanya melihat akun hub miliknya sendiri');
  perform t.check(t.fails(format($q$update public.hub_accounts set wa_number = '628111111111' where user_id = %L$q$, a)), 'pengguna tidak bisa mengisi nomor WhatsApp langsung (harus lewat kode dan bot)');
  perform t.check(t.fails(format($q$update public.hub_accounts set partner_id = %L where user_id = %L$q$, c, a)), 'pengguna tidak bisa mengubah pasangan langsung (harus lewat fungsi)');
  update public.hub_accounts set display_name = 'Rafif', daily_kcal_target = 1800 where user_id = a;
  get diagnostics n = row_count;
  perform t.check(n = 1, 'pengguna bisa mengubah nama dan target kalori sendiri');
  perform t.check(t.fails(format($q$update public.hub_accounts set daily_kcal_target = 99999 where user_id = %L$q$, a)), 'target kalori di luar batas ditolak');
  update public.hub_accounts set display_name = 'Curang' where user_id = b;
  get diagnostics n = row_count;
  perform t.check(n = 0, 'A tidak bisa mengubah akun hub B');
  perform t.check(t.fails($q$insert into public.hub_accounts (user_id) values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd')$q$), 'pengguna tidak bisa membuat akun hub sembarang');

  -- ===== kode tautan WhatsApp =====
  code := public.create_wa_link_code();
  perform t.check((code->>'code') ~ '^[0-9]{6}$', 'kode tautan WhatsApp 6 digit');
  perform t.check((select wa_link_expires > now() from public.hub_accounts where user_id = a), 'kode tautan punya masa berlaku');
  perform public.unlink_whatsapp();
  perform t.check((select wa_link_code is null from public.hub_accounts where user_id = a), 'putuskan WhatsApp membersihkan kode');

  -- ===== anon dan tabel server =====
  perform t.as_anon();
  perform t.check(t.fails('select * from public.food_logs'), 'anon tidak boleh membaca food_logs');
  perform t.check(t.fails('select * from public.food_items'), 'anon tidak boleh membaca food_items');
  perform t.check(t.fails('select * from public.hub_accounts'), 'anon tidak boleh membaca hub_accounts');
  perform t.check(t.fails('select public.partner_status()'), 'anon tidak boleh memanggil partner_status');
  perform t.as_user(a);
  perform t.check(t.fails('select * from public.wa_messages'), 'pengguna biasa tidak boleh membaca wa_messages');
  perform t.check(t.fails($q$insert into public.wa_messages (message_id, wa_number) values ('x', '628111')$q$), 'pengguna biasa tidak boleh menulis wa_messages');
  perform t.check(t.fails('select public.foodlog_bump_parent()'), 'fungsi internal pemicu tidak bisa dipanggil pengguna');

  -- ===== pemicu waktu ubah + hapus berantai =====
  -- (pemicu waktu ubah diuji terpisah di 20_updated_at.sql karena butuh transaksi berbeda)
  perform t.as_user(a);
  update public.food_items set portion = 'setengah piring', calories = 275 where id = i_a;
  get diagnostics n = row_count;
  perform t.check(n = 1, 'A bisa mengubah itemnya sendiri');
  perform t.as_user(a);
  delete from public.food_logs where id = la;
  perform t.as_root();
  perform t.check((select count(*) from public.food_items where id = i_a) = 0, 'menghapus catatan ikut menghapus item-nya');

  -- ===== pasangan dilepas: akses hilang =====
  perform t.as_user(a);
  perform public.set_partner_by_email('');
  perform t.as_user(b);
  select count(*) into n from public.food_logs where user_id = a;
  perform t.check(n = 0, 'setelah dilepas A, B tidak lagi melihat catatan A');

  -- ===== email tidak dikenal tidak membocorkan apa-apa =====
  perform t.as_user(a);
  perform public.set_partner_by_email('tidak.ada@example.com');
  perform t.check((public.partner_status()->>'status') = 'none', 'email tidak terdaftar: status tetap "belum ada" tanpa galat');
  perform t.as_root();
  raise notice 'SEMUA PEMERIKSAAN RLS SELESAI';
end $$;
