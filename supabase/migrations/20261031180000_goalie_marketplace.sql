-- Separate marketplace switches for skater spots and goalie spots, a goalie price
-- mode, and an unread mark on join requests. Safe to run more than once.

alter table public.skates
  add column if not exists open_goalies_to_public boolean not null default false;

alter table public.skates
  add column if not exists goalie_price_mode text not null default 'free';

do $$
begin
  alter table public.skates
    add constraint skates_goalie_price_mode
    check (goalie_price_mode in ('free', 'same', 'custom'));
exception
  when duplicate_object then null;
end $$;

alter table public.join_requests
  add column if not exists seen_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'join_requests'
  ) then
    alter publication supabase_realtime add table public.join_requests;
  end if;
end $$;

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
    earth_distance(ll_to_earth(origin_lat, origin_lng), ll_to_earth(r.lat, r.lng)) / 1609.344
  from public.skates s
  join public.rinks r on r.id = s.rink_id
  join public.profiles p on p.id = s.captain_id
  where s.status = 'scheduled'
    and s.starts_at > now()
    and p.active
    and p.role = 'captain'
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
    earth_distance(ll_to_earth(origin_lat, origin_lng), ll_to_earth(r.lat, r.lng)) / 1609.344
  from public.skates s
  join public.rinks r on r.id = s.rink_id
  join public.profiles p on p.id = s.captain_id
  where s.id = skate
    and s.status = 'scheduled'
    and s.starts_at > now()
    and p.active
    and p.role = 'captain'
    and (s.open_to_public or s.open_goalies_to_public);
$$;

revoke all on function public.list_open_skates(double precision, double precision, double precision, text) from public;
revoke all on function public.get_open_skate(uuid, double precision, double precision) from public;
grant execute on function public.list_open_skates(double precision, double precision, double precision, text) to anon, authenticated;
grant execute on function public.get_open_skate(uuid, double precision, double precision) to anon, authenticated;
