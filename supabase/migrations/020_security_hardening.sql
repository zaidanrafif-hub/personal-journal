-- 020: pengerasan keamanan (dari hasil get_advisors, 18 Des 2026).
-- Aman untuk produksi: hanya mencabut akses yang tidak dipakai aplikasi.
-- Fungsi admin_* TIDAK dicabut di sini; perlu dicek dulu di preview.

-- 1. Fungsi internal jangan bisa dipanggil lewat /rest/v1/rpc oleh anon.
revoke execute on function public.rls_auto_enable() from anon, authenticated, public;

-- 2. Fungsi tanpa search_path tetap: kunci search_path agar tidak bisa dibajak.
alter function public.all_permissions() set search_path = public, pg_temp;
alter function public.reserved_permissions() set search_path = public, pg_temp;
alter function public.current_aal() set search_path = public, pg_temp;

-- 3. Fungsi admin tidak perlu bisa dipanggil pengunjung tanpa login.
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname like 'admin\_%' escape '\'
  loop
    execute format('revoke execute on function %s from anon, public', r.sig);
  end loop;
end $$;
