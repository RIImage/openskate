-- Payment choice (cash or app), captain app instructions, and one team captain per side.
-- Safe to run after the initial migration.

alter table public.profiles add column if not exists payment_instructions text;
alter table public.skates add column if not exists payment_instructions text;
alter table public.skate_roster add column if not exists is_team_captain boolean not null default false;
alter table public.skate_roster add column if not exists payment_method text;
alter table public.join_requests add column if not exists payment_method text;

do $$ begin
  alter table public.skate_roster
    add constraint skate_roster_payment_method_check
    check (payment_method is null or payment_method in ('cash', 'app'));
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.join_requests
    add constraint join_requests_payment_method_check
    check (payment_method is null or payment_method in ('cash', 'app'));
exception when duplicate_object then null;
end $$;

create unique index if not exists skate_roster_one_captain_per_team
  on public.skate_roster (skate_id, team)
  where is_team_captain and team is not null;
