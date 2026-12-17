-- Per-member completion state for shared program tasks.
-- Keep legacy is_completed/completed_by columns untouched for backwards compatibility.
create table if not exists public.upgrade_shared_program_item_completions (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.upgrade_shared_program_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  completed boolean not null default true,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint upgrade_shared_program_item_completions_item_user_key unique (item_id, user_id)
);

create index if not exists upgrade_shared_program_item_completions_user_idx
  on public.upgrade_shared_program_item_completions(user_id, item_id);

alter table public.upgrade_shared_program_item_completions enable row level security;

drop policy if exists upgrade_shared_program_item_completions_select_participants on public.upgrade_shared_program_item_completions;
create policy upgrade_shared_program_item_completions_select_participants
on public.upgrade_shared_program_item_completions
for select to authenticated
using (
  exists (
    select 1 from public.upgrade_shared_program_items i
    join public.upgrade_shared_programs sp on sp.id = i.program_id
    join public.upgrade_partners p
      on ((p.inviter_id = sp.created_by and p.partner_id = sp.partner_id)
       or (p.inviter_id = sp.partner_id and p.partner_id = sp.created_by))
    where i.id = upgrade_shared_program_item_completions.item_id
      and auth.uid() in (sp.created_by, sp.partner_id)
  )
);

drop policy if exists upgrade_shared_program_item_completions_insert_self on public.upgrade_shared_program_item_completions;
create policy upgrade_shared_program_item_completions_insert_self
on public.upgrade_shared_program_item_completions
for insert to authenticated
with check (
  user_id = (select auth.uid()) and completed = true
  and exists (
    select 1 from public.upgrade_shared_program_items i
    join public.upgrade_shared_programs sp on sp.id = i.program_id
    join public.upgrade_partners p
      on ((p.inviter_id = sp.created_by and p.partner_id = sp.partner_id)
       or (p.inviter_id = sp.partner_id and p.partner_id = sp.created_by))
    where i.id = upgrade_shared_program_item_completions.item_id
      and auth.uid() in (sp.created_by, sp.partner_id)
  )
);

drop policy if exists upgrade_shared_program_item_completions_update_self on public.upgrade_shared_program_item_completions;
create policy upgrade_shared_program_item_completions_update_self
on public.upgrade_shared_program_item_completions
for update to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.upgrade_shared_program_items i
    join public.upgrade_shared_programs sp on sp.id = i.program_id
    join public.upgrade_partners p
      on ((p.inviter_id = sp.created_by and p.partner_id = sp.partner_id)
       or (p.inviter_id = sp.partner_id and p.partner_id = sp.created_by))
    where i.id = upgrade_shared_program_item_completions.item_id
      and auth.uid() in (sp.created_by, sp.partner_id)
  )
);

drop policy if exists upgrade_shared_program_item_completions_delete_self on public.upgrade_shared_program_item_completions;
create policy upgrade_shared_program_item_completions_delete_self
on public.upgrade_shared_program_item_completions
for delete to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.upgrade_shared_program_items i
    join public.upgrade_shared_programs sp on sp.id = i.program_id
    join public.upgrade_partners p
      on ((p.inviter_id = sp.created_by and p.partner_id = sp.partner_id)
       or (p.inviter_id = sp.partner_id and p.partner_id = sp.created_by))
    where i.id = upgrade_shared_program_item_completions.item_id
      and auth.uid() in (sp.created_by, sp.partner_id)
  )
);

grant select, insert, update, delete on public.upgrade_shared_program_item_completions to authenticated;

-- Preserve legacy completion records when the completing member is known.
insert into public.upgrade_shared_program_item_completions (item_id, user_id, completed, completed_at)
select i.id, i.completed_by, true, i.completed_at
from public.upgrade_shared_program_items i
where i.is_completed = true and i.completed_by is not null
on conflict (item_id, user_id) do nothing;
