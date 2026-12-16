-- 018: kolom minuman di form harian: bisa menulis air putih dan minuman lain sekaligus, beserta jumlahnya.
update public.custom_modules m
set fields = (
  select jsonb_agg(
    case
      when x->>'key' = 'minuman' then jsonb_set(jsonb_set(x, '{label}', '"Minuman: air putih, es teh, jus (tulis jumlahnya)"'), '{type}', '"textarea"')
      when x->>'key' = 'air' then jsonb_set(x, '{label}', '"Air putih (gelas)"')
      else x
    end order by o)
  from jsonb_array_elements(m.fields) with ordinality as t(x, o)
)
where m.key = 'harian';
