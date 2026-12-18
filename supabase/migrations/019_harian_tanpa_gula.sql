-- 019: kolom Gula dihapus dari form harian. Skor minuman manis kini dibaca dari tulisan minuman.
-- Data lama di custom_module_entries tetap ada (kolom gula hanya tidak ditampilkan lagi).
update public.custom_modules m
set fields = (
  select coalesce(jsonb_agg(f order by ord), '[]'::jsonb)
  from jsonb_array_elements(m.fields) with ordinality as t(f, ord)
  where f->>'key' <> 'gula'
)
where m.key = 'harian';
