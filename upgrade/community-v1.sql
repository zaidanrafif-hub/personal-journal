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
