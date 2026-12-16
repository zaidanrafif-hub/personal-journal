-- Partner invitations and accepted connections for upgrade.id.
create table if not exists public.upgrade_partner_invitations (
 id uuid primary key default gen_random_uuid(),
 inviter_id uuid not null references auth.users(id) on delete cascade,
 invitee_email text not null check (invitee_email=lower(btrim(invitee_email))),
 token uuid not null unique default gen_random_uuid(),
 status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled','expired')),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now()+interval '7 days'),
 accepted_at timestamptz,
 accepted_by uuid references auth.users(id) on delete set null
);
create index if not exists upgrade_partner_invites_sender_idx on public.upgrade_partner_invitations(inviter_id,created_at desc);
create index if not exists upgrade_partner_invites_email_idx on public.upgrade_partner_invitations(invitee_email,status);
create table if not exists public.upgrade_partners (
 id uuid primary key default gen_random_uuid(),
 inviter_id uuid not null references auth.users(id) on delete cascade,
 partner_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 constraint upgrade_partners_not_self check(inviter_id<>partner_id),
 constraint upgrade_partners_pair_unique unique(inviter_id,partner_id)
);
create index if not exists upgrade_partners_inviter_idx on public.upgrade_partners(inviter_id);
create index if not exists upgrade_partners_partner_idx on public.upgrade_partners(partner_id);
alter table public.upgrade_partner_invitations enable row level security;
alter table public.upgrade_partners enable row level security;
drop policy if exists upgrade_partner_invites_read_participants on public.upgrade_partner_invitations;
create policy upgrade_partner_invites_read_participants on public.upgrade_partner_invitations for select to authenticated using(inviter_id=(select auth.uid()) or invitee_email=lower(coalesce((select auth.jwt()->>'email'),'')));
drop policy if exists upgrade_partner_invites_sender_delete on public.upgrade_partner_invitations;
create policy upgrade_partner_invites_sender_delete on public.upgrade_partner_invitations for delete to authenticated using(inviter_id=(select auth.uid()) and status='pending');
drop policy if exists upgrade_partners_read_participants on public.upgrade_partners;
create policy upgrade_partners_read_participants on public.upgrade_partners for select to authenticated using(inviter_id=(select auth.uid()) or partner_id=(select auth.uid()));
drop policy if exists upgrade_partners_delete_participants on public.upgrade_partners;
create policy upgrade_partners_delete_participants on public.upgrade_partners for delete to authenticated using(inviter_id=(select auth.uid()) or partner_id=(select auth.uid()));
revoke all on public.upgrade_partner_invitations,public.upgrade_partners from anon,public,authenticated;
grant select,delete on public.upgrade_partner_invitations to authenticated;
grant select,delete on public.upgrade_partners to authenticated;
revoke truncate,trigger,references on public.upgrade_partner_invitations,public.upgrade_partners from authenticated;
create or replace function public.upgrade_create_partner_invitation(p_email text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_email text; v_id uuid; v_token uuid; v_sender_email text;
begin
 if auth.uid() is null then raise exception 'Silakan masuk terlebih dahulu.'; end if;
 v_email:=lower(btrim(coalesce(p_email,'')));
 if v_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then raise exception 'Masukkan alamat email yang valid.'; end if;
 v_sender_email:=lower(coalesce((select auth.jwt()->>'email'),''));
 if v_email=v_sender_email then raise exception 'Kamu tidak bisa mengundang email sendiri.'; end if;
 if exists(select 1 from public.upgrade_partners p join auth.users u on u.id=case when p.inviter_id=auth.uid() then p.partner_id else p.inviter_id end where (p.inviter_id=auth.uid() or p.partner_id=auth.uid()) and lower(u.email)=v_email) then raise exception 'Email ini sudah terhubung sebagai partner.'; end if;
 if exists(select 1 from public.upgrade_partner_invitations i where i.inviter_id=auth.uid() and i.invitee_email=v_email and i.status='pending' and i.expires_at>now()) then raise exception 'Undangan untuk email ini masih menunggu jawaban.'; end if;
 insert into public.upgrade_partner_invitations(inviter_id,invitee_email) values(auth.uid(),v_email) returning id,token into v_id,v_token;
 return jsonb_build_object('id',v_id,'token',v_token,'email',v_email);
end; $$;
create or replace function public.upgrade_accept_partner_invitation(p_token text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_inv public.upgrade_partner_invitations%rowtype; v_email text;
begin
 if auth.uid() is null then raise exception 'Masuk ke akun Personal Journal terlebih dahulu.'; end if;
 v_email:=lower(coalesce((select auth.jwt()->>'email'),''));
 select * into v_inv from public.upgrade_partner_invitations where token::text=btrim(coalesce(p_token,'')) for update;
 if v_inv.id is null then raise exception 'Undangan tidak ditemukan atau tautannya tidak valid.'; end if;
 if v_inv.invitee_email<>v_email then raise exception 'Undangan ini dikirim ke email lain. Masuk dengan email yang menerima undangan.'; end if;
 if v_inv.status='accepted' and v_inv.accepted_by=auth.uid() then return jsonb_build_object('status','accepted'); end if;
 if v_inv.status<>'pending' or v_inv.expires_at<now() then raise exception 'Undangan sudah tidak berlaku.'; end if;
 if v_inv.inviter_id=auth.uid() then raise exception 'Kamu tidak dapat menerima undangan sendiri.'; end if;
 insert into public.upgrade_partners(inviter_id,partner_id) values(v_inv.inviter_id,auth.uid()) on conflict(inviter_id,partner_id) do nothing;
 update public.upgrade_partner_invitations set status='accepted',accepted_at=now(),accepted_by=auth.uid() where id=v_inv.id;
 return jsonb_build_object('status','accepted');
end; $$;
create or replace function public.upgrade_decline_partner_invitation(p_token text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_inv public.upgrade_partner_invitations%rowtype; v_email text;
begin
 if auth.uid() is null then raise exception 'Silakan masuk terlebih dahulu.'; end if;
 v_email:=lower(coalesce((select auth.jwt()->>'email'),''));
 select * into v_inv from public.upgrade_partner_invitations where token::text=btrim(coalesce(p_token,'')) for update;
 if v_inv.id is null or v_inv.invitee_email<>v_email then raise exception 'Undangan tidak ditemukan untuk akun ini.'; end if;
 if v_inv.status<>'pending' then raise exception 'Undangan sudah diproses.'; end if;
 update public.upgrade_partner_invitations set status='declined' where id=v_inv.id;
 return jsonb_build_object('status','declined');
end; $$;
create or replace function public.upgrade_list_partner_data()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_email text:=lower(coalesce((select auth.jwt()->>'email'),''));
begin
 if v_uid is null then raise exception 'Silakan masuk terlebih dahulu.'; end if;
 return jsonb_build_object(
  'partners',coalesce((select jsonb_agg(jsonb_build_object('user_id',u.id,'email',u.email,'connected_at',p.created_at) order by p.created_at desc) from public.upgrade_partners p join auth.users u on u.id=case when p.inviter_id=v_uid then p.partner_id else p.inviter_id end where p.inviter_id=v_uid or p.partner_id=v_uid),'[]'::jsonb),
  'sent',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'email',i.invitee_email,'token',i.token,'status',i.status,'created_at',i.created_at,'expires_at',i.expires_at) order by i.created_at desc) from public.upgrade_partner_invitations i where i.inviter_id=v_uid),'[]'::jsonb),
  'received',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'email',u.email,'token',i.token,'status',i.status,'created_at',i.created_at,'expires_at',i.expires_at) order by i.created_at desc) from public.upgrade_partner_invitations i join auth.users u on u.id=i.inviter_id where i.invitee_email=v_email),'[]'::jsonb)
 );
end; $$;
revoke all on function public.upgrade_create_partner_invitation(text) from public,anon;
revoke all on function public.upgrade_accept_partner_invitation(text) from public,anon;
revoke all on function public.upgrade_decline_partner_invitation(text) from public,anon;
revoke all on function public.upgrade_list_partner_data() from public,anon;
grant execute on function public.upgrade_create_partner_invitation(text) to authenticated;
grant execute on function public.upgrade_accept_partner_invitation(text) to authenticated;
grant execute on function public.upgrade_decline_partner_invitation(text) to authenticated;
grant execute on function public.upgrade_list_partner_data() to authenticated;


-- Optional partner progress sharing, hardened to require an active connection.
-- Explicit, opt-in partner progress sharing for upgrade.id.
-- Personal journals, finance, Food Log, and community data are intentionally excluded.

create table if not exists public.upgrade_partner_shares (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  partner_id uuid not null references auth.users(id) on delete cascade,
  share_habits boolean not null default false,
  share_goals boolean not null default false,
  share_programs boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint upgrade_partner_shares_not_self check (owner_id <> partner_id),
  constraint upgrade_partner_shares_pair_unique unique (owner_id, partner_id)
);

create index if not exists upgrade_partner_shares_partner_idx
  on public.upgrade_partner_shares(partner_id, owner_id);

alter table public.upgrade_partner_shares enable row level security;
revoke all on public.upgrade_partner_shares from anon, public, authenticated;
grant select, insert, update, delete on public.upgrade_partner_shares to authenticated;

drop policy if exists upgrade_partner_shares_read_participants on public.upgrade_partner_shares;
create policy upgrade_partner_shares_read_participants
on public.upgrade_partner_shares for select to authenticated
using (
  owner_id = (select auth.uid())
  or (
    partner_id = (select auth.uid())
    and exists (
      select 1 from public.upgrade_partners p
      where (p.inviter_id = owner_id and p.partner_id = partner_id)
         or (p.inviter_id = partner_id and p.partner_id = owner_id)
    )
  )
);

drop policy if exists upgrade_partner_shares_owner_insert on public.upgrade_partner_shares;
create policy upgrade_partner_shares_owner_insert
on public.upgrade_partner_shares for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.upgrade_partners p
    where (p.inviter_id = owner_id and p.partner_id = partner_id)
       or (p.inviter_id = partner_id and p.partner_id = owner_id)
  )
);

drop policy if exists upgrade_partner_shares_owner_update on public.upgrade_partner_shares;
create policy upgrade_partner_shares_owner_update
on public.upgrade_partner_shares for update to authenticated
using (owner_id = (select auth.uid()))
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.upgrade_partners p
    where (p.inviter_id = owner_id and p.partner_id = partner_id)
       or (p.inviter_id = partner_id and p.partner_id = owner_id)
  )
);

drop policy if exists upgrade_partner_shares_owner_delete on public.upgrade_partner_shares;
create policy upgrade_partner_shares_owner_delete
on public.upgrade_partner_shares for delete to authenticated
using (owner_id = (select auth.uid()));

-- Additive SELECT policies: existing owner-only policies remain in place.
drop policy if exists upgrade_partner_shared_habits_read on public.upgrade_habits;
create policy upgrade_partner_shared_habits_read
on public.upgrade_habits for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    where s.owner_id = upgrade_habits.user_id
      and s.partner_id = (select auth.uid())
      and s.share_habits = true
  )
);

drop policy if exists upgrade_partner_shared_habit_logs_read on public.upgrade_habit_logs;
create policy upgrade_partner_shared_habit_logs_read
on public.upgrade_habit_logs for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    where s.owner_id = upgrade_habit_logs.user_id
      and s.partner_id = (select auth.uid())
      and s.share_habits = true
  )
);

drop policy if exists upgrade_partner_shared_goals_read on public.upgrade_goals;
create policy upgrade_partner_shared_goals_read
on public.upgrade_goals for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    where s.owner_id = upgrade_goals.user_id
      and s.partner_id = (select auth.uid())
      and s.share_goals = true
  )
);

drop policy if exists upgrade_partner_shared_programs_read on public.upgrade_programs;
create policy upgrade_partner_shared_programs_read
on public.upgrade_programs for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    where s.owner_id = upgrade_programs.user_id
      and s.partner_id = (select auth.uid())
      and s.share_programs = true
  )
);

drop policy if exists upgrade_partner_shared_program_items_read on public.upgrade_program_items;
create policy upgrade_partner_shared_program_items_read
on public.upgrade_program_items for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    where s.owner_id = upgrade_program_items.user_id
      and s.partner_id = (select auth.uid())
      and s.share_programs = true
  )
);

grant select on public.upgrade_habits, public.upgrade_habit_logs,
  public.upgrade_goals, public.upgrade_programs, public.upgrade_program_items
to authenticated;


-- Hardened policy definitions: sharing is valid only while the partner link exists.
drop policy if exists upgrade_partner_shares_read_participants on public.upgrade_partner_shares;
create policy upgrade_partner_shares_read_participants
on public.upgrade_partner_shares for select to authenticated
using (
  owner_id = (select auth.uid())
  or (
    partner_id = (select auth.uid())
    and exists (
      select 1 from public.upgrade_partners p
      where (p.inviter_id = public.upgrade_partner_shares.owner_id
             and p.partner_id = public.upgrade_partner_shares.partner_id)
         or (p.inviter_id = public.upgrade_partner_shares.partner_id
             and p.partner_id = public.upgrade_partner_shares.owner_id)
    )
  )
);

drop policy if exists upgrade_partner_shares_owner_insert on public.upgrade_partner_shares;
create policy upgrade_partner_shares_owner_insert
on public.upgrade_partner_shares for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.upgrade_partners p
    where (p.inviter_id = public.upgrade_partner_shares.owner_id
           and p.partner_id = public.upgrade_partner_shares.partner_id)
       or (p.inviter_id = public.upgrade_partner_shares.partner_id
           and p.partner_id = public.upgrade_partner_shares.owner_id)
  )
);

drop policy if exists upgrade_partner_shares_owner_update on public.upgrade_partner_shares;
create policy upgrade_partner_shares_owner_update
on public.upgrade_partner_shares for update to authenticated
using (owner_id = (select auth.uid()))
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.upgrade_partners p
    where (p.inviter_id = public.upgrade_partner_shares.owner_id
           and p.partner_id = public.upgrade_partner_shares.partner_id)
       or (p.inviter_id = public.upgrade_partner_shares.partner_id
           and p.partner_id = public.upgrade_partner_shares.owner_id)
  )
);

drop policy if exists upgrade_partner_shared_habits_read on public.upgrade_habits;
create policy upgrade_partner_shared_habits_read
on public.upgrade_habits for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    join public.upgrade_partners p
      on ((p.inviter_id = s.owner_id and p.partner_id = s.partner_id)
       or (p.inviter_id = s.partner_id and p.partner_id = s.owner_id))
    where s.owner_id = upgrade_habits.user_id
      and s.partner_id = (select auth.uid())
      and s.share_habits = true
  )
);

drop policy if exists upgrade_partner_shared_habit_logs_read on public.upgrade_habit_logs;
create policy upgrade_partner_shared_habit_logs_read
on public.upgrade_habit_logs for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    join public.upgrade_partners p
      on ((p.inviter_id = s.owner_id and p.partner_id = s.partner_id)
       or (p.inviter_id = s.partner_id and p.partner_id = s.owner_id))
    where s.owner_id = upgrade_habit_logs.user_id
      and s.partner_id = (select auth.uid())
      and s.share_habits = true
  )
);

drop policy if exists upgrade_partner_shared_goals_read on public.upgrade_goals;
create policy upgrade_partner_shared_goals_read
on public.upgrade_goals for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    join public.upgrade_partners p
      on ((p.inviter_id = s.owner_id and p.partner_id = s.partner_id)
       or (p.inviter_id = s.partner_id and p.partner_id = s.owner_id))
    where s.owner_id = upgrade_goals.user_id
      and s.partner_id = (select auth.uid())
      and s.share_goals = true
  )
);

drop policy if exists upgrade_partner_shared_programs_read on public.upgrade_programs;
create policy upgrade_partner_shared_programs_read
on public.upgrade_programs for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    join public.upgrade_partners p
      on ((p.inviter_id = s.owner_id and p.partner_id = s.partner_id)
       or (p.inviter_id = s.partner_id and p.partner_id = s.owner_id))
    where s.owner_id = upgrade_programs.user_id
      and s.partner_id = (select auth.uid())
      and s.share_programs = true
  )
);

drop policy if exists upgrade_partner_shared_program_items_read on public.upgrade_program_items;
create policy upgrade_partner_shared_program_items_read
on public.upgrade_program_items for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    join public.upgrade_partners p
      on ((p.inviter_id = s.owner_id and p.partner_id = s.partner_id)
       or (p.inviter_id = s.partner_id and p.partner_id = s.owner_id))
    where s.owner_id = upgrade_program_items.user_id
      and s.partner_id = (select auth.uid())
      and s.share_programs = true
  )
);


-- Current Partner sharing policies (opt-in and disconnect-safe)
-- Explicit, opt-in partner progress sharing for upgrade.id.
-- Personal journals, finance, Food Log, and community data are intentionally excluded.

create table if not exists public.upgrade_partner_shares (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  partner_id uuid not null references auth.users(id) on delete cascade,
  share_habits boolean not null default false,
  share_goals boolean not null default false,
  share_programs boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint upgrade_partner_shares_not_self check (owner_id <> partner_id),
  constraint upgrade_partner_shares_pair_unique unique (owner_id, partner_id)
);

create index if not exists upgrade_partner_shares_partner_idx
  on public.upgrade_partner_shares(partner_id, owner_id);

alter table public.upgrade_partner_shares enable row level security;
revoke all on public.upgrade_partner_shares from anon, public, authenticated;
grant select, insert, update, delete on public.upgrade_partner_shares to authenticated;

drop policy if exists upgrade_partner_shares_read_participants on public.upgrade_partner_shares;
create policy upgrade_partner_shares_read_participants
on public.upgrade_partner_shares for select to authenticated
using (
  owner_id = (select auth.uid())
  or (
    partner_id = (select auth.uid())
    and exists (
      select 1 from public.upgrade_partners p
      where (p.inviter_id = owner_id and p.partner_id = partner_id)
         or (p.inviter_id = partner_id and p.partner_id = owner_id)
    )
  )
);

drop policy if exists upgrade_partner_shares_owner_insert on public.upgrade_partner_shares;
create policy upgrade_partner_shares_owner_insert
on public.upgrade_partner_shares for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.upgrade_partners p
    where (p.inviter_id = owner_id and p.partner_id = partner_id)
       or (p.inviter_id = partner_id and p.partner_id = owner_id)
  )
);

drop policy if exists upgrade_partner_shares_owner_update on public.upgrade_partner_shares;
create policy upgrade_partner_shares_owner_update
on public.upgrade_partner_shares for update to authenticated
using (owner_id = (select auth.uid()))
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.upgrade_partners p
    where (p.inviter_id = owner_id and p.partner_id = partner_id)
       or (p.inviter_id = partner_id and p.partner_id = owner_id)
  )
);

drop policy if exists upgrade_partner_shares_owner_delete on public.upgrade_partner_shares;
create policy upgrade_partner_shares_owner_delete
on public.upgrade_partner_shares for delete to authenticated
using (owner_id = (select auth.uid()));

-- Additive SELECT policies: existing owner-only policies remain in place.
drop policy if exists upgrade_partner_shared_habits_read on public.upgrade_habits;
create policy upgrade_partner_shared_habits_read
on public.upgrade_habits for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    where s.owner_id = upgrade_habits.user_id
      and s.partner_id = (select auth.uid())
      and s.share_habits = true
  )
);

drop policy if exists upgrade_partner_shared_habit_logs_read on public.upgrade_habit_logs;
create policy upgrade_partner_shared_habit_logs_read
on public.upgrade_habit_logs for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    where s.owner_id = upgrade_habit_logs.user_id
      and s.partner_id = (select auth.uid())
      and s.share_habits = true
  )
);

drop policy if exists upgrade_partner_shared_goals_read on public.upgrade_goals;
create policy upgrade_partner_shared_goals_read
on public.upgrade_goals for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    where s.owner_id = upgrade_goals.user_id
      and s.partner_id = (select auth.uid())
      and s.share_goals = true
  )
);

drop policy if exists upgrade_partner_shared_programs_read on public.upgrade_programs;
create policy upgrade_partner_shared_programs_read
on public.upgrade_programs for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    where s.owner_id = upgrade_programs.user_id
      and s.partner_id = (select auth.uid())
      and s.share_programs = true
  )
);

drop policy if exists upgrade_partner_shared_program_items_read on public.upgrade_program_items;
create policy upgrade_partner_shared_program_items_read
on public.upgrade_program_items for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    where s.owner_id = upgrade_program_items.user_id
      and s.partner_id = (select auth.uid())
      and s.share_programs = true
  )
);

grant select on public.upgrade_habits, public.upgrade_habit_logs,
  public.upgrade_goals, public.upgrade_programs, public.upgrade_program_items
to authenticated;


drop policy if exists upgrade_partner_shares_read_participants on public.upgrade_partner_shares;
create policy upgrade_partner_shares_read_participants
on public.upgrade_partner_shares for select to authenticated
using (
  owner_id = (select auth.uid())
  or (
    partner_id = (select auth.uid())
    and exists (
      select 1 from public.upgrade_partners p
      where (p.inviter_id = public.upgrade_partner_shares.owner_id
             and p.partner_id = public.upgrade_partner_shares.partner_id)
         or (p.inviter_id = public.upgrade_partner_shares.partner_id
             and p.partner_id = public.upgrade_partner_shares.owner_id)
    )
  )
);

drop policy if exists upgrade_partner_shares_owner_insert on public.upgrade_partner_shares;
create policy upgrade_partner_shares_owner_insert
on public.upgrade_partner_shares for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.upgrade_partners p
    where (p.inviter_id = public.upgrade_partner_shares.owner_id
           and p.partner_id = public.upgrade_partner_shares.partner_id)
       or (p.inviter_id = public.upgrade_partner_shares.partner_id
           and p.partner_id = public.upgrade_partner_shares.owner_id)
  )
);

drop policy if exists upgrade_partner_shares_owner_update on public.upgrade_partner_shares;
create policy upgrade_partner_shares_owner_update
on public.upgrade_partner_shares for update to authenticated
using (owner_id = (select auth.uid()))
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.upgrade_partners p
    where (p.inviter_id = public.upgrade_partner_shares.owner_id
           and p.partner_id = public.upgrade_partner_shares.partner_id)
       or (p.inviter_id = public.upgrade_partner_shares.partner_id
           and p.partner_id = public.upgrade_partner_shares.owner_id)
  )
);

drop policy if exists upgrade_partner_shared_habits_read on public.upgrade_habits;
create policy upgrade_partner_shared_habits_read
on public.upgrade_habits for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    join public.upgrade_partners p
      on ((p.inviter_id = s.owner_id and p.partner_id = s.partner_id)
       or (p.inviter_id = s.partner_id and p.partner_id = s.owner_id))
    where s.owner_id = upgrade_habits.user_id
      and s.partner_id = (select auth.uid())
      and s.share_habits = true
  )
);

drop policy if exists upgrade_partner_shared_habit_logs_read on public.upgrade_habit_logs;
create policy upgrade_partner_shared_habit_logs_read
on public.upgrade_habit_logs for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    join public.upgrade_partners p
      on ((p.inviter_id = s.owner_id and p.partner_id = s.partner_id)
       or (p.inviter_id = s.partner_id and p.partner_id = s.owner_id))
    where s.owner_id = upgrade_habit_logs.user_id
      and s.partner_id = (select auth.uid())
      and s.share_habits = true
  )
);

drop policy if exists upgrade_partner_shared_goals_read on public.upgrade_goals;
create policy upgrade_partner_shared_goals_read
on public.upgrade_goals for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    join public.upgrade_partners p
      on ((p.inviter_id = s.owner_id and p.partner_id = s.partner_id)
       or (p.inviter_id = s.partner_id and p.partner_id = s.owner_id))
    where s.owner_id = upgrade_goals.user_id
      and s.partner_id = (select auth.uid())
      and s.share_goals = true
  )
);

drop policy if exists upgrade_partner_shared_programs_read on public.upgrade_programs;
create policy upgrade_partner_shared_programs_read
on public.upgrade_programs for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    join public.upgrade_partners p
      on ((p.inviter_id = s.owner_id and p.partner_id = s.partner_id)
       or (p.inviter_id = s.partner_id and p.partner_id = s.owner_id))
    where s.owner_id = upgrade_programs.user_id
      and s.partner_id = (select auth.uid())
      and s.share_programs = true
  )
);

drop policy if exists upgrade_partner_shared_program_items_read on public.upgrade_program_items;
create policy upgrade_partner_shared_program_items_read
on public.upgrade_program_items for select to authenticated
using (
  exists (
    select 1 from public.upgrade_partner_shares s
    join public.upgrade_partners p
      on ((p.inviter_id = s.owner_id and p.partner_id = s.partner_id)
       or (p.inviter_id = s.partner_id and p.partner_id = s.owner_id))
    where s.owner_id = upgrade_program_items.user_id
      and s.partner_id = (select auth.uid())
      and s.share_programs = true
  )
);


drop policy if exists upgrade_partner_shares_owner_delete on public.upgrade_partner_shares;
create policy upgrade_partner_shares_participant_delete
on public.upgrade_partner_shares for delete to authenticated
using (
  owner_id = (select auth.uid())
  or partner_id = (select auth.uid())
);


-- Migration 023: shared programs and reminders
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


-- Migration 024: harden shared program delete policies
drop policy if exists upgrade_shared_programs_delete_participants on public.upgrade_shared_programs;
create policy upgrade_shared_programs_delete_participants on public.upgrade_shared_programs
for delete to authenticated using (
  (select auth.uid()) in (created_by,partner_id)
  and exists (select 1 from public.upgrade_partners p
    where (p.inviter_id=created_by and p.partner_id=partner_id)
       or (p.inviter_id=partner_id and p.partner_id=created_by))
);
drop policy if exists upgrade_shared_program_items_delete_participants on public.upgrade_shared_program_items;
create policy upgrade_shared_program_items_delete_participants on public.upgrade_shared_program_items
for delete to authenticated using (
  exists (select 1 from public.upgrade_shared_programs sp
    join public.upgrade_partners p on
      ((p.inviter_id=sp.created_by and p.partner_id=sp.partner_id)
       or (p.inviter_id=sp.partner_id and p.partner_id=sp.created_by))
    where sp.id=program_id and (select auth.uid()) in (sp.created_by,sp.partner_id))
);


-- Migration 025: qualify partner pair columns and revoke anonymous table access
drop policy if exists upgrade_shared_programs_select_participants on public.upgrade_shared_programs;
create policy upgrade_shared_programs_select_participants on public.upgrade_shared_programs
for select to authenticated using (
  (select auth.uid()) in (created_by,partner_id)
  and exists (select 1 from public.upgrade_partners p
    where (p.inviter_id=upgrade_shared_programs.created_by and p.partner_id=upgrade_shared_programs.partner_id)
       or (p.inviter_id=upgrade_shared_programs.partner_id and p.partner_id=upgrade_shared_programs.created_by))
);
drop policy if exists upgrade_shared_programs_insert_creator on public.upgrade_shared_programs;
create policy upgrade_shared_programs_insert_creator on public.upgrade_shared_programs
for insert to authenticated with check (
  created_by=(select auth.uid())
  and exists (select 1 from public.upgrade_partners p
    where (p.inviter_id=upgrade_shared_programs.created_by and p.partner_id=upgrade_shared_programs.partner_id)
       or (p.inviter_id=upgrade_shared_programs.partner_id and p.partner_id=upgrade_shared_programs.created_by))
);
drop policy if exists upgrade_shared_programs_update_participants on public.upgrade_shared_programs;
create policy upgrade_shared_programs_update_participants on public.upgrade_shared_programs
for update to authenticated using (
  (select auth.uid()) in (created_by,partner_id)
  and exists (select 1 from public.upgrade_partners p
    where (p.inviter_id=upgrade_shared_programs.created_by and p.partner_id=upgrade_shared_programs.partner_id)
       or (p.inviter_id=upgrade_shared_programs.partner_id and p.partner_id=upgrade_shared_programs.created_by))
) with check (
  (select auth.uid()) in (created_by,partner_id)
  and exists (select 1 from public.upgrade_partners p
    where (p.inviter_id=upgrade_shared_programs.created_by and p.partner_id=upgrade_shared_programs.partner_id)
       or (p.inviter_id=upgrade_shared_programs.partner_id and p.partner_id=upgrade_shared_programs.created_by))
);
drop policy if exists upgrade_shared_programs_delete_participants on public.upgrade_shared_programs;
create policy upgrade_shared_programs_delete_participants on public.upgrade_shared_programs
for delete to authenticated using (
  (select auth.uid()) in (created_by,partner_id)
  and exists (select 1 from public.upgrade_partners p
    where (p.inviter_id=upgrade_shared_programs.created_by and p.partner_id=upgrade_shared_programs.partner_id)
       or (p.inviter_id=upgrade_shared_programs.partner_id and p.partner_id=upgrade_shared_programs.created_by))
);
revoke all on public.upgrade_shared_programs,public.upgrade_shared_program_items,public.upgrade_reminders from anon;
grant select,insert,update,delete on public.upgrade_shared_programs,public.upgrade_shared_program_items,public.upgrade_reminders to authenticated;
