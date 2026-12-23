-- Smart Capture keyword and source metadata. Additive only; existing module tables are untouched.
create table if not exists public.upgrade_smart_capture_metadata (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 destination text not null check (destination in ('task','goal','habit','ibadah','journal','program','utbk_session','reminder')),
 record_id uuid not null,
 keywords text[] not null default '{}',
 original_text text,
 created_at timestamptz not null default now()
);
create index if not exists upgrade_smart_capture_metadata_user_record_idx on public.upgrade_smart_capture_metadata(user_id,destination,record_id);
alter table public.upgrade_smart_capture_metadata enable row level security;
drop policy if exists upgrade_smart_capture_metadata_select_own on public.upgrade_smart_capture_metadata;
create policy upgrade_smart_capture_metadata_select_own on public.upgrade_smart_capture_metadata for select to authenticated using (auth.uid()=user_id);
drop policy if exists upgrade_smart_capture_metadata_insert_own on public.upgrade_smart_capture_metadata;
create policy upgrade_smart_capture_metadata_insert_own on public.upgrade_smart_capture_metadata for insert to authenticated with check (auth.uid()=user_id);
drop policy if exists upgrade_smart_capture_metadata_update_own on public.upgrade_smart_capture_metadata;
create policy upgrade_smart_capture_metadata_update_own on public.upgrade_smart_capture_metadata for update to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
drop policy if exists upgrade_smart_capture_metadata_delete_own on public.upgrade_smart_capture_metadata;
create policy upgrade_smart_capture_metadata_delete_own on public.upgrade_smart_capture_metadata for delete to authenticated using (auth.uid()=user_id);
grant select,insert,update,delete on public.upgrade_smart_capture_metadata to authenticated;
