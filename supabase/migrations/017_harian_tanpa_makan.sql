-- 017: form harian tidak lagi memuat kolom makan (pagi, siang, sore/malam, lainnya).
-- Makan dicatat di tab Makan. Isian lama tetap tersimpan di database, hanya tidak ditampilkan.
update public.custom_modules m
set fields = coalesce((
  select jsonb_agg(x order by o)
  from jsonb_array_elements(m.fields) with ordinality as t(x, o)
  where x->>'key' not in ('pagi', 'siang', 'sore_malam', 'lainnya')
), '[]'::jsonb)
where m.key = 'harian';
