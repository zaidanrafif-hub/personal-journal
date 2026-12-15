-- upgrade.id security hardening v1
-- Authenticated browser users need row-level CRUD only.
-- TRUNCATE bypasses RLS; REFERENCES and TRIGGER are not required by the client.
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
