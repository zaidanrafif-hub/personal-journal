-- Extend the existing per-user AI quota ledger for the isolated daily planner feature.
alter table public.upgrade_ai_usage
  drop constraint if exists upgrade_ai_usage_feature_check;

alter table public.upgrade_ai_usage
  add constraint upgrade_ai_usage_feature_check
  check (feature = any (array['weekly_review','goal_plan','assistant','daily_planner']::text[]));
