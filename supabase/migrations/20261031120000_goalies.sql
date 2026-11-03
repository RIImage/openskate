-- Goalies hold their own spots and can skate at a different price (often free).
-- Existing skates start with zero goalie spots so current rosters stay skater-only
-- until a captain turns goalies on.

alter table public.skates
  add column goalie_spots integer not null default 0,
  add column goalie_price_cents integer not null default 0;

alter table public.skates
  add constraint skates_goalie_spots_range check (goalie_spots between 0 and 4),
  add constraint skates_goalie_price_nonnegative check (goalie_price_cents >= 0);

alter table public.contacts
  add column is_goalie boolean not null default false;

alter table public.skate_roster
  add column player_role text not null default 'skater';

alter table public.skate_roster
  add constraint skate_roster_player_role check (player_role in ('skater', 'goalie'));

alter table public.join_requests
  add column player_role text not null default 'skater';

alter table public.join_requests
  add constraint join_requests_player_role check (player_role in ('skater', 'goalie'));

create or replace function public.spots_remaining(skate uuid)
returns integer
language sql
stable
set search_path = public
as $$
  select s.total_spots - coalesce(count(sr.id), 0)::integer
  from public.skates s
  left join public.skate_roster sr
    on sr.skate_id = s.id and sr.status <> 'out' and sr.player_role <> 'goalie'
  where s.id = skate
  group by s.total_spots;
$$;

create or replace function public.goalie_spots_remaining(skate uuid)
returns integer
language sql
stable
set search_path = public
as $$
  select s.goalie_spots - coalesce(count(sr.id), 0)::integer
  from public.skates s
  left join public.skate_roster sr
    on sr.skate_id = s.id and sr.status <> 'out' and sr.player_role = 'goalie'
  where s.id = skate
  group by s.goalie_spots;
$$;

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
  distance_miles double precision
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
    earth_distance(ll_to_earth(origin_lat, origin_lng), ll_to_earth(r.lat, r.lng)) / 1609.344
  from public.skates s
  join public.rinks r on r.id = s.rink_id
  join public.profiles p on p.id = s.captain_id
  where s.open_to_public
    and s.status = 'scheduled'
    and s.starts_at > now()
    and p.active
    and p.role = 'captain'
    and (skill is null or skill = '' or skill = 'All' or s.skill_level = skill)
    and earth_distance(ll_to_earth(origin_lat, origin_lng), ll_to_earth(r.lat, r.lng)) / 1609.344 <= radius_miles
    and (
      public.spots_remaining(s.id) > 0
      or public.goalie_spots_remaining(s.id) > 0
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
  distance_miles double precision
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
    earth_distance(ll_to_earth(origin_lat, origin_lng), ll_to_earth(r.lat, r.lng)) / 1609.344
  from public.skates s
  join public.rinks r on r.id = s.rink_id
  join public.profiles p on p.id = s.captain_id
  where s.id = skate
    and s.open_to_public
    and s.status = 'scheduled'
    and s.starts_at > now()
    and p.active
    and p.role = 'captain';
$$;

revoke all on function public.list_open_skates(double precision, double precision, double precision, text) from public;
revoke all on function public.get_open_skate(uuid, double precision, double precision) from public;
grant execute on function public.list_open_skates(double precision, double precision, double precision, text) to anon, authenticated;
grant execute on function public.get_open_skate(uuid, double precision, double precision) to anon, authenticated;
