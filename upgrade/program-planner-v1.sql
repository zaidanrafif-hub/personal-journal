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
