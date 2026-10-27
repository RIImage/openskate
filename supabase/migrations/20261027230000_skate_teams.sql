-- One team picker per player. A team is a name plus a jersey color, configured per skate.
-- The old skate_roster.team (light/dark) and jersey_color columns stay so existing rows
-- and queries keep working. New assignments write team_id and copy the color back.

create table public.skate_teams (
  id uuid primary key default gen_random_uuid(),
  skate_id uuid not null references public.skates (id) on delete cascade,
  name text not null,
  jersey_color text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint skate_teams_name_len check (char_length(btrim(name)) between 1 and 40),
  constraint skate_teams_color_len check (char_length(btrim(jersey_color)) between 1 and 40),
  unique (skate_id, name)
);

create index skate_teams_skate_idx on public.skate_teams (skate_id, sort_order, name);

alter table public.skate_roster
  add column team_id uuid references public.skate_teams (id) on delete set null;

alter table public.join_requests
  add column team_id uuid references public.skate_teams (id) on delete set null;

-- White and Dark for every skate already in the database.
insert into public.skate_teams (skate_id, name, jersey_color, sort_order)
select id, 'White', 'White', 0 from public.skates
union all
select id, 'Dark', 'Dark', 1 from public.skates;

-- A roster row with a jersey and no light/dark side keeps that color as its own team.
insert into public.skate_teams (skate_id, name, jersey_color, sort_order)
select distinct r.skate_id, btrim(r.jersey_color), btrim(r.jersey_color), 2
from public.skate_roster r
where r.team is null
  and r.jersey_color is not null
  and char_length(btrim(r.jersey_color)) between 1 and 40
  and not exists (
    select 1 from public.skate_teams t
    where t.skate_id = r.skate_id and lower(t.name) = lower(btrim(r.jersey_color))
  );

update public.skate_roster r
set
  team_id = t.id,
  jersey_color = t.jersey_color
from public.skate_teams t
where t.skate_id = r.skate_id
  and r.team_id is null
  and (
    (r.team = 'light' and t.name = 'White')
    or (r.team = 'dark' and t.name = 'Dark')
    or (
      r.team is null
      and r.jersey_color is not null
      and lower(t.name) = lower(btrim(r.jersey_color))
    )
  );

-- One team captain per configured team, instead of per light/dark side.
drop index if exists public.skate_roster_one_captain_per_team;

create unique index skate_roster_one_captain_per_skate_team
  on public.skate_roster (skate_id, team_id)
  where is_team_captain and team_id is not null;

alter table public.skate_teams enable row level security;

create policy skate_teams_captain on public.skate_teams
for all to authenticated
using (
  public.is_admin() or exists (
    select 1 from public.skates s where s.id = skate_id and s.captain_id = auth.uid()
  )
)
with check (
  public.is_admin() or exists (
    select 1 from public.skates s where s.id = skate_id and s.captain_id = auth.uid()
  )
);

create policy skate_teams_public_read on public.skate_teams
for select to anon, authenticated
using (
  exists (
    select 1 from public.skates s
    where s.id = skate_id and s.open_to_public and s.status = 'scheduled'
  )
);

grant select on table public.skate_teams to anon, authenticated;
grant insert, update, delete on table public.skate_teams to authenticated;
