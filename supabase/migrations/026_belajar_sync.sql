-- 026: sinkronisasi Belajar UTBK antar perangkat.
-- Sudah ada di database sebelum file ini dibuat; file ini melengkapi repo dan aman diulang (if not exists / create or replace).
-- Tiap catatan dikunci per pengguna. Yang paling baru (ts, lalu dev) yang menang. Penghapusan disimpan sebagai tanda hapus.
-- Tabel tidak punya kebijakan RLS: akses hanya lewat fungsi belajar_sync (security definer).

create table if not exists public.belajar_records (
  user_id uuid not null references auth.users(id) on delete cascade,
  key     text not null,
  ts      bigint not null check (ts >= 0 and ts <= 4102444800000),
  dev     text not null check (dev ~ '^[a-z0-9]{4,16}$'),
  deleted boolean not null default false,
  value   jsonb,
  seq     bigint not null default nextval('public.belajar_records_seq'),
  primary key (user_id, key),
  constraint belajar_records_key_check check (key ~ '^(utbk|plan|blk|dt|ses|try|err|wk|tp)(:[A-Za-z0-9_-]{1,40}){0,2}$'),
  constraint belajar_records_value_check check (
    (deleted and value is null)
    or ((not deleted) and value is not null and octet_length(value::text) <= 4000)
  )
);

create sequence if not exists public.belajar_records_seq;
create index if not exists belajar_records_user_seq_idx on public.belajar_records (user_id, seq);
alter table public.belajar_records enable row level security;

revoke all on public.belajar_records from public, anon, authenticated;
revoke all on function public.belajar_sync(jsonb, bigint) from public, anon;
grant execute on function public.belajar_sync(jsonb, bigint) to authenticated, service_role;

create or replace function public.belajar_sync(p_rows jsonb default '[]'::jsonb, p_since bigint default 0)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  uid     uuid   := auth.uid();
  now_ms  bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  n_in    int;
  v_ok    jsonb;
  v_bad   jsonb;
  n_have  bigint;
  n_new   bigint;
  page    jsonb;
  n_page  int;
  cur     bigint;
  more    boolean;
begin
  if uid is null then raise exception 'Perlu masuk dulu.' using errcode = '28000'; end if;
  if p_rows is null then p_rows := '[]'::jsonb; end if;
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'p_rows harus berupa daftar.' using errcode = '22023'; end if;
  n_in := jsonb_array_length(p_rows);
  if n_in > 500 then raise exception 'Maksimal 500 catatan per panggilan.' using errcode = '22023'; end if;
  p_since := greatest(coalesce(p_since, 0), 0);

  -- Satu panggilan per pengguna pada satu waktu: urutan seq jadi sama dengan urutan commit, sehingga penanda tarik aman.
  perform pg_advisory_xact_lock(hashtextextended('belajar:' || uid::text, 0));

  v_bad := '[]'::jsonb;
  if n_in > 0 then
    with raw as (
      select x.key, x.ts, x.dev, coalesce(x.deleted, false) as deleted, x.value
      from jsonb_to_recordset(p_rows) as x(key text, ts bigint, dev text, deleted boolean, value jsonb)
    ), good as (
      select * from raw
      where key ~ '^(utbk|plan|blk|dt|ses|try|err|wk|tp)(:[A-Za-z0-9_-]{1,40}){0,2}$'
        and dev ~ '^[a-z0-9]{4,16}$'
        and ts between 0 and 4102444800000
        and (deleted or (value is not null and jsonb_typeof(value) <> 'null' and octet_length(value::text) <= 4000))
    )
    select
      coalesce((select jsonb_agg(to_jsonb(o)) from (
        select distinct on (g.key) g.key, least(g.ts, now_ms + 60000) as ts, g.dev, g.deleted,
               case when g.deleted then null else g.value end as value
        from good g order by g.key, g.ts desc, g.dev desc) o), '[]'::jsonb),
      coalesce((select jsonb_agg(left(coalesce(r.key, ''), 60)) from (
        select key from raw where key is null or key not in (select key from good) limit 20) r), '[]'::jsonb)
    into v_ok, v_bad;

    -- Batas hanya berlaku untuk catatan BARU; memperbarui atau menghapus catatan lama selalu boleh.
    select count(*) into n_new from jsonb_to_recordset(v_ok) as o(key text)
    where not exists (select 1 from public.belajar_records b where b.user_id = uid and b.key = o.key);
    select count(*) into n_have from public.belajar_records where user_id = uid;
    if n_have + n_new > 20000 then
      raise exception 'Batas 20000 catatan tercapai.' using errcode = '54000';
    end if;

    insert into public.belajar_records as b (user_id, key, ts, dev, deleted, value)
    select uid, o.key, o.ts, o.dev, o.deleted, o.value
    from jsonb_to_recordset(v_ok) as o(key text, ts bigint, dev text, deleted boolean, value jsonb)
    on conflict (user_id, key) do update
      set ts = excluded.ts, dev = excluded.dev, deleted = excluded.deleted, value = excluded.value,
          seq = nextval('public.belajar_records_seq')
      where (excluded.ts, excluded.dev) > (b.ts, b.dev);
  end if;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.seq), '[]'::jsonb), count(*) into page, n_page
  from (select key, ts, dev, deleted, value, seq from public.belajar_records
        where user_id = uid and seq > p_since order by seq limit 1001) t;
  more := n_page > 1000;
  if more then page := page - 1000; end if;
  cur := case when jsonb_array_length(page) = 0 then p_since
              else (page -> (jsonb_array_length(page) - 1) ->> 'seq')::bigint end;

  return jsonb_build_object('now', now_ms, 'rows', page, 'cursor', cur, 'more', more, 'rejected', v_bad);
end $function$;
