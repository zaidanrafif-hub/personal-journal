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
 if v_email !~* '^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$' then raise exception 'Masukkan alamat email yang valid.'; end if;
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
