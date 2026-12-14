-- 011: kolom gizi tambahan per item makanan (diambil dari food_catalog.per100 yang diatur admin)
-- + nonaktifkan waktu makan "olahraga" (salah tambah dari Admin; aplikasi tidak memakainya).
-- Aman diulang.

alter table public.food_items
  add column if not exists nutrients jsonb not null default '{}'::jsonb;

update public.food_meal_types set active = false where key = 'olahraga';
