-- Uji migrasi 014 (teks aplikasi). Gagal = ada assert yang tidak terpenuhi.
do $$
declare r jsonb;
begin
  -- teks biasa diterima, kosong dibuang, spasi dipangkas
  r := public.validate_config('texts', '{"hub.judul":"  Halo  ","hub.kosong":"   ","fl.judul":"Makan"}'::jsonb);
  assert r = '{"hub.judul":"Halo","fl.judul":"Makan"}'::jsonb, 'teks biasa: ' || r::text;

  -- kunci dan nilai buruk ditolak
  begin perform public.validate_config('texts', '{"Hub Judul":"x"}'::jsonb); raise exception 'kunci buruk lolos'; exception when sqlstate '22023' then null; end;
  begin perform public.validate_config('texts', '{"hub.x":5}'::jsonb); raise exception 'angka lolos'; exception when sqlstate '22023' then null; end;
  begin perform public.validate_config('texts', '["a"]'::jsonb); raise exception 'array lolos'; exception when sqlstate '22023' then null; end;
  begin perform public.validate_config('texts', jsonb_build_object('hub.x', repeat('a', 501))); raise exception 'panjang lolos'; exception when sqlstate '22023' then null; end;
  begin perform public.validate_config('texts', '{"hub.x":"<b>x</b>"}'::jsonb); raise exception 'markup lolos'; exception when sqlstate '22023' then null; end;

  -- validasi lama tetap bekerja untuk theme
  r := public.validate_config('theme', '{"radius":12,"fontScale":1,"mode":"auto","cardStyle":"elevated","buttonStyle":"filled","density":"comfortable"}'::jsonb);
  assert (r->>'radius')::int = 12, 'theme rusak';

  -- kunci 'texts' diizinkan di kedua tabel
  assert exists (select 1 from pg_constraint where conname = 'published_config_key_check' and pg_get_constraintdef(oid) like '%texts%'), 'constraint published';
  assert exists (select 1 from pg_constraint where conname = 'config_versions_key_check' and pg_get_constraintdef(oid) like '%texts%'), 'constraint versi';

  -- anon tidak boleh menjalankan validasi
  assert not has_function_privilege('anon', 'public.validate_config(text,jsonb)', 'execute'), 'anon bisa validasi';
  raise notice 'LULUS: teks konfigurasi';
end $$;
