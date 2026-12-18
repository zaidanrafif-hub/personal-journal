-- Consolidated upgrade.id schema. Review and run only after approval in the intended Supabase environment.

-- upgrade.id v1 — isolated tables; does not alter Personal Journal or Food Log tables.
-- Review this migration before running it in the production project.
create table if not exists public.upgrade_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null check (char_length(title) between 1 and 100),
  description text not null default '',
  category text not null default 'Pribadi',
  due_date date,
  progress integer not null default 0 check (progress between 0 and 100),
  status text not null default 'active' check (status in ('active','completed','paused')),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.upgrade_habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 100),
  category text not null default 'Pribadi',
  frequency text not null default 'Harian' check (frequency in ('Harian','Hari kerja','Mingguan')),
  target numeric check (target is null or target > 0),
  unit text not null default 'kali',
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(id,user_id)
);
create table if not exists public.upgrade_habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  habit_id uuid not null,
  activity_date date not null,
  completed boolean not null default false,
  value numeric,
  note text not null default '',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint upgrade_habit_logs_habit_owner_fk foreign key (habit_id,user_id)
    references public.upgrade_habits(id,user_id) on delete cascade,
  unique(habit_id,activity_date)
);
create table if not exists public.upgrade_journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  entry_date date not null,
  mood text not null default 'Biasa',
  content text not null check (char_length(content) <= 8000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id,entry_date)
);
create table if not exists public.upgrade_programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null check (char_length(title) between 1 and 100),
  category text not null default 'Pengembangan diri',
  description text not null default '',
  start_date date not null default current_date,
  end_date date,
  status text not null default 'Berjalan' check (status in ('Berjalan','Selesai','Jeda')),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists upgrade_goals_user_status_idx on public.upgrade_goals(user_id,status);
create index if not exists upgrade_habits_user_idx on public.upgrade_habits(user_id);
create index if not exists upgrade_logs_user_date_idx on public.upgrade_habit_logs(user_id,activity_date desc);
create index if not exists upgrade_journal_user_date_idx on public.upgrade_journal_entries(user_id,entry_date desc);
create index if not exists upgrade_programs_user_idx on public.upgrade_programs(user_id);

alter table public.upgrade_goals enable row level security;
alter table public.upgrade_habits enable row level security;
alter table public.upgrade_habit_logs enable row level security;
alter table public.upgrade_journal_entries enable row level security;
alter table public.upgrade_programs enable row level security;

drop policy if exists "upgrade_goals_owner_all" on public.upgrade_goals;
create policy "upgrade_goals_owner_all" on public.upgrade_goals for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "upgrade_habits_owner_all" on public.upgrade_habits;
create policy "upgrade_habits_owner_all" on public.upgrade_habits for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "upgrade_logs_owner_all" on public.upgrade_habit_logs;
create policy "upgrade_logs_owner_all" on public.upgrade_habit_logs for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "upgrade_journal_owner_all" on public.upgrade_journal_entries;
create policy "upgrade_journal_owner_all" on public.upgrade_journal_entries for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "upgrade_programs_owner_all" on public.upgrade_programs;
create policy "upgrade_programs_owner_all" on public.upgrade_programs for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select,insert,update,delete on public.upgrade_goals to authenticated;
grant select,insert,update,delete on public.upgrade_habits to authenticated;
grant select,insert,update,delete on public.upgrade_habit_logs to authenticated;
grant select,insert,update,delete on public.upgrade_journal_entries to authenticated;
grant select,insert,update,delete on public.upgrade_programs to authenticated;

-- No community access is granted here. Community policies will be added only after
-- membership, invite-code and shared-progress rules are designed and tested.


-- upgrade.id additive foundation v2
-- Safe to review: adds only upgrade_* tables/indexes/policies. Does not alter Personal Journal or Food Log.
begin;

create unique index if not exists upgrade_goals_id_user_uidx
  on public.upgrade_goals(id,user_id);
create unique index if not exists upgrade_programs_id_user_uidx
  on public.upgrade_programs(id,user_id);

create table if not exists public.upgrade_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_id uuid not null,
  title text not null check (char_length(title) between 1 and 140),
  due_date date,
  status text not null default 'pending' check (status in ('pending','completed')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint upgrade_milestones_goal_owner_fk
    foreign key(goal_id,user_id) references public.upgrade_goals(id,user_id) on delete cascade
);

create table if not exists public.upgrade_program_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  program_id uuid not null,
  item_type text not null check (item_type in ('goal','habit','task')),
  goal_id uuid,
  habit_id uuid,
  title text not null check (char_length(title) between 1 and 140),
  description text not null default '',
  sort_order integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint upgrade_program_items_program_owner_fk
    foreign key(program_id,user_id) references public.upgrade_programs(id,user_id) on delete cascade,
  constraint upgrade_program_items_goal_owner_fk
    foreign key(goal_id,user_id) references public.upgrade_goals(id,user_id) on delete cascade,
  constraint upgrade_program_items_habit_owner_fk
    foreign key(habit_id,user_id) references public.upgrade_habits(id,user_id) on delete cascade,
  constraint upgrade_program_items_type_ref_check check (
    (item_type = 'goal' and goal_id is not null and habit_id is null) or
    (item_type = 'habit' and habit_id is not null and goal_id is null) or
    (item_type = 'task' and goal_id is null and habit_id is null)
  )
);

create table if not exists public.upgrade_reflections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  period_type text not null check (period_type in ('week','month','year')),
  period_start date not null,
  content text not null default '' check (char_length(content) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id,period_type,period_start)
);

create index if not exists upgrade_milestones_goal_idx
  on public.upgrade_milestones(user_id,goal_id,sort_order);
create index if not exists upgrade_program_items_program_idx
  on public.upgrade_program_items(user_id,program_id,sort_order);
create index if not exists upgrade_reflections_period_idx
  on public.upgrade_reflections(user_id,period_type,period_start desc);

alter table public.upgrade_milestones enable row level security;
alter table public.upgrade_program_items enable row level security;
alter table public.upgrade_reflections enable row level security;

drop policy if exists upgrade_milestones_owner_all on public.upgrade_milestones;
create policy upgrade_milestones_owner_all on public.upgrade_milestones
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists upgrade_program_items_owner_all on public.upgrade_program_items;
create policy upgrade_program_items_owner_all on public.upgrade_program_items
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists upgrade_reflections_owner_all on public.upgrade_reflections;
create policy upgrade_reflections_owner_all on public.upgrade_reflections
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select,insert,update,delete on public.upgrade_milestones to authenticated;
grant select,insert,update,delete on public.upgrade_program_items to authenticated;
grant select,insert,update,delete on public.upgrade_reflections to authenticated;

commit;


-- Database-level uniqueness for program links.
create unique index if not exists upgrade_program_items_unique_goal
  on public.upgrade_program_items(program_id, goal_id)
  where item_type = 'goal' and goal_id is not null;
create unique index if not exists upgrade_program_items_unique_habit
  on public.upgrade_program_items(program_id, habit_id)
  where item_type = 'habit' and habit_id is not null;

-- These tables are private to authenticated users; do not expose them to anon/PUBLIC.
revoke all privileges on table
  public.upgrade_goals,
  public.upgrade_habits,
  public.upgrade_habit_logs,
  public.upgrade_journal_entries,
  public.upgrade_programs,
  public.upgrade_milestones,
  public.upgrade_program_items,
  public.upgrade_reflections
from anon, public;

grant select, insert, update, delete on table
  public.upgrade_goals,
  public.upgrade_habits,
  public.upgrade_habit_logs,
  public.upgrade_journal_entries,
  public.upgrade_programs,
  public.upgrade_milestones,
  public.upgrade_program_items,
  public.upgrade_reflections
to authenticated;

-- Keep browser-role permissions limited to row-level CRUD.
-- TRUNCATE bypasses RLS; REFERENCES and TRIGGER are not needed by the client.
revoke truncate, references, trigger on table
  public.upgrade_goals,
  public.upgrade_habits,
  public.upgrade_habit_logs,
  public.upgrade_journal_entries,
  public.upgrade_programs,
  public.upgrade_milestones,
  public.upgrade_program_items,
  public.upgrade_reflections
from authenticated;


-- upgrade.id Program Planner v1
-- Additive only: does not alter Personal Journal or Food Log tables.
alter table public.upgrade_programs
  add column if not exists main_goal_id uuid,
  add column if not exists evaluation text not null default '';

alter table public.upgrade_program_items
  add column if not exists phase_title text not null default 'Tahap 1',
  add column if not exists is_completed boolean not null default false,
  add column if not exists due_date date,
  add column if not exists completed_at timestamptz;

create index if not exists upgrade_program_items_program_phase_idx
  on public.upgrade_program_items(user_id, program_id, phase_title, sort_order);

comment on column public.upgrade_programs.main_goal_id is
  'Optional primary goal reference; app only resolves goals owned by the current user.';
comment on column public.upgrade_programs.evaluation is
  'Private evaluation notes for this program.';
comment on column public.upgrade_program_items.phase_title is
  'Phase grouping label within a program.';
comment on column public.upgrade_program_items.is_completed is
  'Completion state for task-type program items; habits and goals keep their source state.';


-- Community v1
-- Community v1 for upgrade.id. Isolated from Personal Journal and Food Log.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
create table if not exists public.upgrade_communities (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 3 and 60),
 description text not null default '' check (char_length(description) <= 500),
 join_code text not null unique,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.upgrade_community_members (
 id uuid primary key default gen_random_uuid(),
 community_id uuid not null references public.upgrade_communities(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null default 'member' check (role in ('owner','moderator','member')),
 joined_at timestamptz not null default now(),
 unique (community_id,user_id)
);
create table if not exists public.upgrade_community_posts (
 id uuid primary key default gen_random_uuid(),
 community_id uuid not null references public.upgrade_communities(id) on delete cascade,
 author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 content text not null check (char_length(btrim(content)) between 1 and 1500),
 created_at timestamptz not null default now()
);
create index if not exists upgrade_community_members_user_idx on public.upgrade_community_members(user_id,joined_at desc);
create index if not exists upgrade_community_posts_feed_idx on public.upgrade_community_posts(community_id,created_at desc);
create or replace function private.is_community_member(p_community_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.upgrade_community_members m where m.community_id=p_community_id and m.user_id=(select auth.uid())); $$;
create or replace function private.is_community_owner(p_community_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.upgrade_community_members m where m.community_id=p_community_id and m.user_id=(select auth.uid()) and m.role='owner'); $$;
revoke all on function private.is_community_member(uuid) from public, anon;
revoke all on function private.is_community_owner(uuid) from public, anon;
grant execute on function private.is_community_member(uuid) to authenticated;
grant execute on function private.is_community_owner(uuid) to authenticated;
alter table public.upgrade_communities enable row level security;
alter table public.upgrade_community_members enable row level security;
alter table public.upgrade_community_posts enable row level security;
drop policy if exists upgrade_communities_member_select on public.upgrade_communities;
create policy upgrade_communities_member_select on public.upgrade_communities for select to authenticated using ((select private.is_community_member(id)));
drop policy if exists upgrade_communities_owner_update on public.upgrade_communities;
create policy upgrade_communities_owner_update on public.upgrade_communities for update to authenticated using ((select private.is_community_owner(id))) with check (owner_id=(select auth.uid()) and (select private.is_community_owner(id)));
drop policy if exists upgrade_community_members_member_select on public.upgrade_community_members;
create policy upgrade_community_members_member_select on public.upgrade_community_members for select to authenticated using ((select private.is_community_member(community_id)));
drop policy if exists upgrade_community_posts_member_select on public.upgrade_community_posts;
create policy upgrade_community_posts_member_select on public.upgrade_community_posts for select to authenticated using ((select private.is_community_member(community_id)));
drop policy if exists upgrade_community_posts_member_insert on public.upgrade_community_posts;
create policy upgrade_community_posts_member_insert on public.upgrade_community_posts for insert to authenticated with check (author_id=(select auth.uid()) and (select private.is_community_member(community_id)));
drop policy if exists upgrade_community_posts_author_delete on public.upgrade_community_posts;
create policy upgrade_community_posts_author_delete on public.upgrade_community_posts for delete to authenticated using (author_id=(select auth.uid()));
revoke all on public.upgrade_communities,public.upgrade_community_members,public.upgrade_community_posts from anon,public;
revoke truncate,trigger,references on public.upgrade_communities,public.upgrade_community_members,public.upgrade_community_posts from authenticated;
grant select,update on public.upgrade_communities to authenticated;
grant select on public.upgrade_community_members to authenticated;
grant select,insert,delete on public.upgrade_community_posts to authenticated;
create or replace function public.upgrade_create_community(p_name text,p_description text default '')
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_code text;
begin
 if auth.uid() is null then raise exception 'Silakan masuk terlebih dahulu.'; end if;
 if char_length(btrim(coalesce(p_name,'')))<3 or char_length(btrim(p_name))>60 then raise exception 'Nama komunitas harus 3–60 karakter.'; end if;
 if char_length(coalesce(p_description,''))>500 then raise exception 'Deskripsi maksimal 500 karakter.'; end if;
 v_code:=upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
 insert into public.upgrade_communities(owner_id,name,description,join_code) values(auth.uid(),btrim(p_name),btrim(coalesce(p_description,'')),v_code) returning id into v_id;
 insert into public.upgrade_community_members(community_id,user_id,role) values(v_id,auth.uid(),'owner');
 return jsonb_build_object('id',v_id,'join_code',v_code);
end; $$;
create or replace function public.upgrade_join_community(p_join_code text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_community public.upgrade_communities%rowtype;
begin
 if auth.uid() is null then raise exception 'Silakan masuk terlebih dahulu.'; end if;
 select * into v_community from public.upgrade_communities where join_code=upper(btrim(coalesce(p_join_code,''))) limit 1;
 if v_community.id is null then raise exception 'Kode komunitas tidak ditemukan.'; end if;
 insert into public.upgrade_community_members(community_id,user_id,role) values(v_community.id,auth.uid(),'member') on conflict(community_id,user_id) do nothing;
 return jsonb_build_object('id',v_community.id,'name',v_community.name);
end; $$;
revoke all on function public.upgrade_create_community(text,text) from public,anon;
revoke all on function public.upgrade_join_community(text) from public,anon;
grant execute on function public.upgrade_create_community(text,text) to authenticated;
grant execute on function public.upgrade_join_community(text) to authenticated;


-- Community v1 least-privilege grants
-- Tighten default table grants for Community v1.
revoke all on public.upgrade_communities, public.upgrade_community_members, public.upgrade_community_posts from authenticated, anon, public;
grant select, update on public.upgrade_communities to authenticated;
grant select on public.upgrade_community_members to authenticated;
grant select, insert, delete on public.upgrade_community_posts to authenticated;
revoke truncate, trigger, references on public.upgrade_communities, public.upgrade_community_members, public.upgrade_community_posts from authenticated;


-- Partner invitations v1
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


-- Partner progress sharing (opt-in, default private)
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
