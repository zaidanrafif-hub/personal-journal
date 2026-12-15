-- Tighten default table grants for Community v1.
revoke all on public.upgrade_communities, public.upgrade_community_members, public.upgrade_community_posts from authenticated, anon, public;
grant select, update on public.upgrade_communities to authenticated;
grant select on public.upgrade_community_members to authenticated;
grant select, insert, delete on public.upgrade_community_posts to authenticated;
revoke truncate, trigger, references on public.upgrade_communities, public.upgrade_community_members, public.upgrade_community_posts from authenticated;
