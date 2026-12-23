-- Target awal zat gizi tambahan (perkiraan AKG dan batas umum). Bisa diubah dari admin.
update public.food_nutrients set target = v.t, target_kind = v.k
from (values
  ('serat', 25, 'min'), ('natrium', 2000, 'max'), ('lemak_jenuh', 20, 'max'),
  ('kafein', 400, 'max'), ('kalsium', 1000, 'min'), ('zat_besi', 13, 'min'),
  ('kalium', 3500, 'min'), ('vitamin_c', 75, 'min'), ('vitamin_a', 600, 'min')
) as v(key, t, k)
where public.food_nutrients.key = v.key and public.food_nutrients.core = false;
