-- Rhode Island Rink Pulse.
--   1. League subs: a skate row with kind = 'sub'. It reuses the public skate
--      page, spot requests, the captain's request inbox and texts. A sub post
--      can ask for goalies only, so skater spots may be 0 on a sub.
--   2. rink_sessions: public ice the rinks run themselves (open hockey,
--      stick & puck, public skate), filled by the scraper or by an admin.
--   3. rink_sources: per-rink on/off switch and how the last scrape went.
-- Safe to run more than once.

-- 1. League subs ------------------------------------------------------------

alter table public.skates add column if not exists kind text not null default 'pickup';
alter table public.skates drop constraint if exists skates_kind_check;
alter table public.skates add constraint skates_kind_check check (kind in ('pickup', 'sub'));

alter table public.skates drop constraint if exists skates_total_spots_check;
alter table public.skates
  add constraint skates_total_spots_check
  check (total_spots <= 40 and (total_spots > 0 or (kind = 'sub' and total_spots = 0)));

-- The marketplace functions return the kind too. The return type changes, so
-- drop and recreate them.
drop function if exists public.list_open_skates(double precision, double precision, double precision, text);
drop function if exists public.get_open_skate(uuid, double precision, double precision);

create function public.list_open_skates(
  origin_lat double precision,
  origin_lng double precision,
  radius_miles double precision,
  skill text default null
)
returns table (
  id uuid,
  title text,
  starts_at timestamptz,
  ends_at timestamptz,
  price_cents integer,
  total_spots integer,
  spots_remaining integer,
  goalie_spots integer,
  goalie_spots_remaining integer,
  goalie_price_cents integer,
  goalie_price_mode text,
  open_to_public boolean,
  open_goalies_to_public boolean,
  skill_level text,
  notes text,
  rink_id uuid,
  rink_name text,
  rink_address text,
  rink_city text,
  rink_region text,
  lat double precision,
  lng double precision,
  captain_id uuid,
  captain_name text,
  distance_miles double precision,
  kind text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    s.id,
    s.title,
    s.starts_at,
    s.ends_at,
    s.price_cents,
    s.total_spots,
    public.spots_remaining(s.id),
    s.goalie_spots,
    public.goalie_spots_remaining(s.id),
    s.goalie_price_cents,
    s.goalie_price_mode,
    s.open_to_public,
    s.open_goalies_to_public,
    s.skill_level,
    s.notes,
    r.id,
    r.name,
    r.address || ', ' || r.city || ', ' || r.region,
    r.city,
    r.region,
    r.lat,
    r.lng,
    p.id,
    p.full_name,
    earth_distance(ll_to_earth(origin_lat, origin_lng), ll_to_earth(r.lat, r.lng)) / 1609.344,
    s.kind
  from public.skates s
  join public.rinks r on r.id = s.rink_id
  join public.profiles p on p.id = s.captain_id
  where s.status = 'scheduled'
    and s.starts_at > now()
    and p.active
    and p.role in ('captain', 'admin')
    and (skill is null or skill = '' or skill = 'All' or s.skill_level = skill)
    and earth_distance(ll_to_earth(origin_lat, origin_lng), ll_to_earth(r.lat, r.lng)) / 1609.344 <= radius_miles
    and (
      (s.open_to_public and public.spots_remaining(s.id) > 0)
      or (s.open_goalies_to_public and public.goalie_spots_remaining(s.id) > 0)
    )
  order by s.starts_at;
$$;

create function public.get_open_skate(
  skate uuid,
  origin_lat double precision,
  origin_lng double precision
)
returns table (
  id uuid,
  title text,
  starts_at timestamptz,
  ends_at timestamptz,
  price_cents integer,
  total_spots integer,
  spots_remaining integer,
  goalie_spots integer,
  goalie_spots_remaining integer,
  goalie_price_cents integer,
  goalie_price_mode text,
  open_to_public boolean,
  open_goalies_to_public boolean,
  skill_level text,
  notes text,
  rink_id uuid,
  rink_name text,
  rink_address text,
  rink_city text,
  rink_region text,
  lat double precision,
  lng double precision,
  captain_id uuid,
  captain_name text,
  distance_miles double precision,
  kind text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    s.id,
    s.title,
    s.starts_at,
    s.ends_at,
    s.price_cents,
    s.total_spots,
    public.spots_remaining(s.id),
    s.goalie_spots,
    public.goalie_spots_remaining(s.id),
    s.goalie_price_cents,
    s.goalie_price_mode,
    s.open_to_public,
    s.open_goalies_to_public,
    s.skill_level,
    s.notes,
    r.id,
    r.name,
    r.address || ', ' || r.city || ', ' || r.region,
    r.city,
    r.region,
    r.lat,
    r.lng,
    p.id,
    p.full_name,
    earth_distance(ll_to_earth(origin_lat, origin_lng), ll_to_earth(r.lat, r.lng)) / 1609.344,
    s.kind
  from public.skates s
  join public.rinks r on r.id = s.rink_id
  join public.profiles p on p.id = s.captain_id
  where s.id = skate
    and s.status = 'scheduled'
    and s.starts_at > now()
    and p.active
    and p.role in ('captain', 'admin')
    and (s.open_to_public or s.open_goalies_to_public);
$$;

revoke all on function public.list_open_skates(double precision, double precision, double precision, text) from public;
revoke all on function public.get_open_skate(uuid, double precision, double precision) from public;
grant execute on function public.list_open_skates(double precision, double precision, double precision, text) to anon, authenticated;
grant execute on function public.get_open_skate(uuid, double precision, double precision) to anon, authenticated;

-- 2. Rink sessions ----------------------------------------------------------

create table if not exists public.rink_sessions (
  id uuid primary key default gen_random_uuid(),
  rink_id uuid not null references public.rinks(id) on delete cascade,
  kind text not null check (kind in ('open_hockey', 'stick_puck', 'public_skate', 'other')),
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  price_text text,
  source text not null check (source in ('scrape', 'manual')),
  source_url text,
  -- Stable key from the rink's feed (or "manual:<id>"), so a rerun updates
  -- the same row instead of adding a copy.
  external_key text not null,
  hidden boolean not null default false,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (rink_id, external_key)
);

create index if not exists rink_sessions_starts_idx on public.rink_sessions (starts_at);

alter table public.rink_sessions enable row level security;

-- Anyone can read visible sessions. Writes go through the service role
-- (scraper and admin actions), or an admin signed in.
drop policy if exists rink_sessions_read on public.rink_sessions;
create policy rink_sessions_read on public.rink_sessions
for select to anon, authenticated
using (not hidden or public.is_admin());

drop policy if exists rink_sessions_admin on public.rink_sessions;
create policy rink_sessions_admin on public.rink_sessions
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

-- 3. Rink sources -----------------------------------------------------------

create table if not exists public.rink_sources (
  -- Feed URLs and parsers live in code (shared/rink-scrapers/sources.ts).
  -- This row holds the admin's on/off switch and the last run's result.
  rink_id uuid primary key references public.rinks(id) on delete cascade,
  enabled boolean not null default true,
  last_run_at timestamptz,
  last_status text check (last_status in ('ok', 'error', 'blocked', 'skipped')),
  last_error text,
  last_count integer,
  updated_at timestamptz not null default now()
);

alter table public.rink_sources enable row level security;

-- Public pages show "From cvmrink.com · checked 3h ago", so the source row is readable.
drop policy if exists rink_sources_read on public.rink_sources;
create policy rink_sources_read on public.rink_sources
for select to anon, authenticated
using (true);

drop policy if exists rink_sources_admin on public.rink_sources;
create policy rink_sources_admin on public.rink_sources
for all to authenticated
using (public.is_admin())
with check (public.is_admin());
