create table if not exists public.upgrade_shared_programs (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete cascade,
  partner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text not null default '',
  due_date date,
  status text not null default 'Berjalan',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (created_by <> partner_id)
);
create index if not exists upgrade_shared_programs_creator_idx on public.upgrade_shared_programs(created_by);
create index if not exists upgrade_shared_programs_partner_idx on public.upgrade_shared_programs(partner_id);

create table if not exists public.upgrade_shared_program_items (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.upgrade_shared_programs(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 180),
  due_date date,
  is_completed boolean not null default false,
  completed_by uuid references auth.users(id) on delete set null,
  completed_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists upgrade_shared_program_items_program_idx on public.upgrade_shared_program_items(program_id,sort_order,created_at);

create table if not exists public.upgrade_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  reminder_time time not null,
  time_zone text not null default 'Asia/Jakarta',
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists upgrade_reminders_user_idx on public.upgrade_reminders(user_id,enabled,reminder_time);

alter table public.upgrade_shared_programs enable row level security;
alter table public.upgrade_shared_program_items enable row level security;
alter table public.upgrade_reminders enable row level security;

drop policy if exists upgrade_shared_programs_select_participants on public.upgrade_shared_programs;
create policy upgrade_shared_programs_select_participants on public.upgrade_shared_programs
for select to authenticated using (
  (select auth.uid()) in (created_by,partner_id)
  and exists (select 1 from public.upgrade_partners p
    where (p.inviter_id=created_by and p.partner_id=partner_id)
       or (p.inviter_id=partner_id and p.partner_id=created_by))
);
drop policy if exists upgrade_shared_programs_insert_creator on public.upgrade_shared_programs;
create policy upgrade_shared_programs_insert_creator on public.upgrade_shared_programs
for insert to authenticated with check (
  created_by=(select auth.uid())
  and exists (select 1 from public.upgrade_partners p
    where (p.inviter_id=created_by and p.partner_id=partner_id)
       or (p.inviter_id=partner_id and p.partner_id=created_by))
);
drop policy if exists upgrade_shared_programs_update_participants on public.upgrade_shared_programs;
create policy upgrade_shared_programs_update_participants on public.upgrade_shared_programs
for update to authenticated using (
  (select auth.uid()) in (created_by,partner_id)
  and exists (select 1 from public.upgrade_partners p
    where (p.inviter_id=created_by and p.partner_id=partner_id)
       or (p.inviter_id=partner_id and p.partner_id=created_by))
) with check (
  (select auth.uid()) in (created_by,partner_id)
  and exists (select 1 from public.upgrade_partners p
    where (p.inviter_id=created_by and p.partner_id=partner_id)
       or (p.inviter_id=partner_id and p.partner_id=created_by))
);
drop policy if exists upgrade_shared_programs_delete_participants on public.upgrade_shared_programs;
create policy upgrade_shared_programs_delete_participants on public.upgrade_shared_programs
for delete to authenticated using (
  (select auth.uid()) in (created_by,partner_id)
);

drop policy if exists upgrade_shared_program_items_select_participants on public.upgrade_shared_program_items;
create policy upgrade_shared_program_items_select_participants on public.upgrade_shared_program_items
for select to authenticated using (
  exists (select 1 from public.upgrade_shared_programs sp
    join public.upgrade_partners p on
      ((p.inviter_id=sp.created_by and p.partner_id=sp.partner_id)
       or (p.inviter_id=sp.partner_id and p.partner_id=sp.created_by))
    where sp.id=program_id and (select auth.uid()) in (sp.created_by,sp.partner_id))
);
drop policy if exists upgrade_shared_program_items_insert_participants on public.upgrade_shared_program_items;
create policy upgrade_shared_program_items_insert_participants on public.upgrade_shared_program_items
for insert to authenticated with check (
  created_by=(select auth.uid()) and exists (
    select 1 from public.upgrade_shared_programs sp
    join public.upgrade_partners p on
      ((p.inviter_id=sp.created_by and p.partner_id=sp.partner_id)
       or (p.inviter_id=sp.partner_id and p.partner_id=sp.created_by))
    where sp.id=program_id and (select auth.uid()) in (sp.created_by,sp.partner_id))
);
drop policy if exists upgrade_shared_program_items_update_participants on public.upgrade_shared_program_items;
create policy upgrade_shared_program_items_update_participants on public.upgrade_shared_program_items
for update to authenticated using (
  exists (select 1 from public.upgrade_shared_programs sp
    join public.upgrade_partners p on
      ((p.inviter_id=sp.created_by and p.partner_id=sp.partner_id)
       or (p.inviter_id=sp.partner_id and p.partner_id=sp.created_by))
    where sp.id=program_id and (select auth.uid()) in (sp.created_by,sp.partner_id))
) with check (
  exists (select 1 from public.upgrade_shared_programs sp
    join public.upgrade_partners p on
      ((p.inviter_id=sp.created_by and p.partner_id=sp.partner_id)
       or (p.inviter_id=sp.partner_id and p.partner_id=sp.created_by))
    where sp.id=program_id and (select auth.uid()) in (sp.created_by,sp.partner_id))
);
drop policy if exists upgrade_shared_program_items_delete_participants on public.upgrade_shared_program_items;
create policy upgrade_shared_program_items_delete_participants on public.upgrade_shared_program_items
for delete to authenticated using (
  exists (select 1 from public.upgrade_shared_programs sp
    where sp.id=program_id and (select auth.uid()) in (sp.created_by,sp.partner_id))
);

drop policy if exists upgrade_reminders_owner_all on public.upgrade_reminders;
create policy upgrade_reminders_owner_all on public.upgrade_reminders
for all to authenticated using (user_id=(select auth.uid()))
with check (user_id=(select auth.uid()));

grant select,insert,update,delete on public.upgrade_shared_programs,public.upgrade_shared_program_items,public.upgrade_reminders to authenticated;
