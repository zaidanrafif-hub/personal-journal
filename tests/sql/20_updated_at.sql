-- Mengubah / menambah / menghapus item harus memperbarui waktu ubah catatannya.
-- Tiap pernyataan di sini berjalan di transaksinya sendiri (autocommit), karena now() tetap dalam satu transaksi.
insert into auth.users (id, email) values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'waktu@example.com') on conflict do nothing;
insert into public.food_logs (id, user_id, date, meal_type) values ('11111111-2222-4333-8444-555555555555', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', '2026-12-07', 'lunch');
select updated_at as t0 from public.food_logs where id = '11111111-2222-4333-8444-555555555555' \gset
select pg_sleep(0.2);
insert into public.food_items (id, log_id, food_name, calories) values ('66666666-7777-4888-8999-000000000000', '11111111-2222-4333-8444-555555555555', 'Bakso', 400);
select updated_at as t1 from public.food_logs where id = '11111111-2222-4333-8444-555555555555' \gset
select pg_sleep(0.2);
update public.food_items set calories = 200 where id = '66666666-7777-4888-8999-000000000000';
select updated_at as t2 from public.food_logs where id = '11111111-2222-4333-8444-555555555555' \gset
select pg_sleep(0.2);
delete from public.food_items where id = '66666666-7777-4888-8999-000000000000';
select updated_at as t3 from public.food_logs where id = '11111111-2222-4333-8444-555555555555' \gset
select (:'t1'::timestamptz > :'t0'::timestamptz) as tambah_item,
       (:'t2'::timestamptz > :'t1'::timestamptz) as ubah_item,
       (:'t3'::timestamptz > :'t2'::timestamptz) as hapus_item \gset
\if :tambah_item \if :ubah_item \if :hapus_item
  \echo LULUS  menambah, mengubah, dan menghapus item memperbarui waktu ubah catatannya
\else \echo GAGAL hapus_item \endif \else \echo GAGAL ubah_item \endif \else \echo GAGAL tambah_item \endif
delete from public.food_logs where id = '11111111-2222-4333-8444-555555555555';
delete from auth.users where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
