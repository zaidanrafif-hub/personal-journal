-- Mencabut akses anonim dari partner_settings_save (fungsi dari 028).
-- Hanya pengguna yang sudah login yang boleh menyimpan pengaturan pasangan.
revoke execute on function public.partner_settings_save(text, boolean) from public, anon;
grant execute on function public.partner_settings_save(text, boolean) to authenticated;
