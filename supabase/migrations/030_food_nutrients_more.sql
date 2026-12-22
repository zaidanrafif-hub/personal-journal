-- Zat gizi tambahan untuk catatan makan: serat, natrium, lemak jenuh, kafein, mineral, vitamin.
-- Target dikosongkan agar penilaian Rapor yang sudah ada tidak berubah.
insert into public.food_nutrients (key, label, unit, target, target_kind, core, active, sort_order) values
  ('serat', 'Serat', 'g', null, null, false, true, 110),
  ('natrium', 'Garam (natrium)', 'mg', null, null, false, true, 120),
  ('lemak_jenuh', 'Lemak jenuh', 'g', null, null, false, true, 130),
  ('kafein', 'Kafein', 'mg', null, null, false, true, 140),
  ('kalsium', 'Kalsium', 'mg', null, null, false, true, 150),
  ('zat_besi', 'Zat besi', 'mg', null, null, false, true, 160),
  ('kalium', 'Kalium', 'mg', null, null, false, true, 170),
  ('vitamin_c', 'Vitamin C', 'mg', null, null, false, true, 180),
  ('vitamin_a', 'Vitamin A', 'mcg', null, null, false, true, 190)
on conflict (key) do nothing;
