-- 014: teks aplikasi (hub, Food Log; nanti Keuangan dan Akun) ikut sistem draf-terbit-kembalikan yang sudah ada.
-- Hanya menambah kunci 'texts'. Validasi theme/home/nav tidak berubah (dipindah ke validate_config_core).
-- Teks disimpan sebagai teks biasa; aplikasi wajib menampilkannya dengan textContent, bukan innerHTML.
-- Aman diulang.

alter table public.config_versions drop constraint if exists config_versions_key_check;
alter table public.config_versions add constraint config_versions_key_check check (key in ('theme','home','nav','texts'));

alter table public.published_config drop constraint if exists published_config_key_check;
alter table public.published_config add constraint published_config_key_check check (key in ('theme','home','nav','texts'));

do $$
begin
  if exists (select 1 from pg_proc where proname = 'validate_config' and pronamespace = 'public'::regnamespace)
     and not exists (select 1 from pg_proc where proname = 'validate_config_core' and pronamespace = 'public'::regnamespace) then
    alter function public.validate_config(text, jsonb) rename to validate_config_core;
  end if;
end $$;

create or replace function public.validate_config(p_key text, p_data jsonb) returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare k text; v jsonb; out jsonb := '{}'::jsonb; n int := 0; s text;
begin
  if p_key <> 'texts' then
    return public.validate_config_core(p_key, p_data);
  end if;
  if jsonb_typeof(p_data) <> 'object' then raise exception 'teks harus objek' using errcode = '22023'; end if;
  for k, v in select key, value from jsonb_each(p_data) loop
    n := n + 1;
    if n > 400 then raise exception 'terlalu banyak teks (maks 400)' using errcode = '22023'; end if;
    if k !~ '^[a-z][a-z0-9_.]{1,79}$' then raise exception 'kunci teks tidak valid: %', k using errcode = '22023'; end if;
    if jsonb_typeof(v) <> 'string' then raise exception 'teks % harus berupa tulisan', k using errcode = '22023'; end if;
    s := btrim(v #>> '{}');
    if char_length(s) > 500 then raise exception 'teks % maks 500 karakter', k using errcode = '22023'; end if;
    if s ~ '[<>]' then raise exception 'teks % tidak boleh berisi tanda < atau >', k using errcode = '22023'; end if;
    -- kosong = pakai teks bawaan aplikasi, jadi tidak disimpan
    if char_length(s) > 0 then out := out || jsonb_build_object(k, s); end if;
  end loop;
  return out;
end $$;

revoke all on function public.validate_config(text, jsonb) from public, anon, authenticated;
revoke all on function public.validate_config_core(text, jsonb) from public, anon, authenticated;
