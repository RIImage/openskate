-- Open Skate v1
-- Captains and one admin only. Do not enable public sign-up.
-- Dashboard: Authentication → Providers → Email → turn off "Allow new users to sign up".
-- Local CLI: supabase/config.toml [auth] enable_signup = false.
-- Geo search uses earthdistance (cube). Supabase includes both extensions.

create extension if not exists pgcrypto;
create extension if not exists cube;
create extension if not exists earthdistance;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('admin', 'captain')),
  full_name text not null,
  email text not null,
  username text,
  invite_token text,
  active boolean not null default true,
  phone text,
  payment_instructions text,
  email_opt_out boolean not null default false,
  unsubscribe_token text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_slug check (username is null or username ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint profiles_phone_e164 check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$')
);

create unique index profiles_email_lower_idx on public.profiles (lower(email));
create unique index profiles_username_idx on public.profiles (username) where username is not null;
create unique index profiles_invite_token_idx on public.profiles (invite_token) where invite_token is not null;

create table public.rinks (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null,
  city text not null,
  region text not null,
  lat double precision not null,
  lng double precision not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index rinks_earth_idx on public.rinks using gist (ll_to_earth(lat, lng));

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  captain_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  weekly_reminder_enabled boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  captain_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid references public.groups (id) on delete set null,
  full_name text not null,
  email text,
  phone text,
  is_regular boolean not null default false,
  email_opt_out boolean not null default false,
  unsubscribe_token text not null unique,
  created_at timestamptz not null default now(),
  constraint contacts_phone_e164 check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$')
);

create index contacts_captain_idx on public.contacts (captain_id);

create table public.skates (
  id uuid primary key default gen_random_uuid(),
  captain_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid references public.groups (id) on delete set null,
  rink_id uuid not null references public.rinks (id),
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  price_cents integer not null check (price_cents >= 0),
  total_spots integer not null check (total_spots > 0 and total_spots <= 40),
  skill_level text not null check (skill_level in ('A', 'B', 'C', 'D', 'Mixed')),
  notes text,
  payment_instructions text,
  open_to_public boolean not null default false,
  status text not null default 'scheduled' check (status in ('scheduled', 'cancelled', 'completed')),
  created_at timestamptz not null default now()
);

create index skates_captain_idx on public.skates (captain_id, starts_at);
create index skates_public_idx on public.skates (open_to_public, starts_at);

create table public.guest_skaters (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  full_name text not null,
  phone text,
  email_opt_out boolean not null default false,
  unsubscribe_token text not null unique,
  created_at timestamptz not null default now(),
  constraint guests_phone_e164 check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$')
);

create table public.skate_roster (
  id uuid primary key default gen_random_uuid(),
  skate_id uuid not null references public.skates (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete set null,
  guest_skater_id uuid references public.guest_skaters (id) on delete set null,
  full_name text not null,
  email text,
  phone text,
  status text not null default 'pending' check (status in ('in', 'out', 'pending')),
  team text check (team is null or team in ('light', 'dark')),
  jersey_color text,
  is_team_captain boolean not null default false,
  payment_method text check (payment_method is null or payment_method in ('cash', 'app')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'pending', 'paid', 'refunded', 'waived')),
  confirm_token text not null unique,
  email_opt_out boolean not null default false,
  unsubscribe_token text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint roster_phone_e164 check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$')
);

create index skate_roster_skate_idx on public.skate_roster (skate_id);
create unique index skate_roster_one_captain_per_team on public.skate_roster (skate_id, team) where is_team_captain and team is not null;
create unique index skate_roster_contact_idx on public.skate_roster (skate_id, contact_id) where contact_id is not null;

create table public.join_requests (
  id uuid primary key default gen_random_uuid(),
  skate_id uuid not null references public.skates (id) on delete cascade,
  guest_skater_id uuid not null references public.guest_skaters (id),
  full_name text not null,
  email text not null,
  phone text,
  payment_method text check (payment_method is null or payment_method in ('cash', 'app')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  view_token text not null unique,
  created_at timestamptz not null default now(),
  unique (skate_id, email)
);

create table public.connect_accounts (
  id uuid primary key default gen_random_uuid(),
  captain_id uuid not null unique references public.profiles (id) on delete cascade,
  stripe_account_id text not null unique,
  charges_enabled boolean not null default false,
  payouts_enabled boolean not null default false,
  details_submitted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  skate_id uuid not null references public.skates (id) on delete cascade,
  roster_id uuid references public.skate_roster (id) on delete set null,
  join_request_id uuid references public.join_requests (id) on delete set null,
  guest_skater_id uuid references public.guest_skaters (id) on delete set null,
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text,
  amount_cents integer not null check (amount_cents >= 0),
  application_fee_cents integer not null default 0,
  currency text not null default 'usd',
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'refunded')),
  captain_stripe_account_id text,
  created_at timestamptz not null default now()
);

create table public.notification_log (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('email', 'sms', 'push')),
  template text not null,
  recipient text not null,
  status text not null check (status in ('sent', 'failed', 'skipped', 'mock_sent', 'opted_out')),
  provider text,
  provider_id text,
  error text,
  subject text,
  skate_id uuid references public.skates (id) on delete set null,
  roster_id uuid references public.skate_roster (id) on delete set null,
  contact_id uuid references public.contacts (id) on delete set null,
  group_id uuid references public.groups (id) on delete set null,
  metadata jsonb,
  created_at timestamptz not null default now()
);

create index notification_log_created_idx on public.notification_log (created_at desc);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
for each row execute function public.touch_updated_at();
create trigger roster_touch before update on public.skate_roster
for each row execute function public.touch_updated_at();
create trigger connect_touch before update on public.connect_accounts
for each row execute function public.touch_updated_at();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and active
  );
$$;

create or replace function public.protect_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and coalesce(auth.role(), '') <> 'service_role'
     and not public.is_admin() then
    raise exception 'role is immutable';
  end if;
  return new;
end;
$$;

create trigger profiles_protect before update on public.profiles
for each row execute function public.protect_profile();

create or replace function public.spots_remaining(skate uuid)
returns integer
language sql
stable
set search_path = public
as $$
  select s.total_spots - coalesce(count(sr.id), 0)::integer
  from public.skates s
  left join public.skate_roster sr
    on sr.skate_id = s.id and sr.status <> 'out'
  where s.id = skate
  group by s.total_spots;
$$;

create or replace function public.list_open_skates(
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
    and public.spots_remaining(s.id) > 0
  order by s.starts_at;
$$;

create or replace function public.get_open_skate(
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

alter table public.profiles enable row level security;
alter table public.rinks enable row level security;
alter table public.groups enable row level security;
alter table public.contacts enable row level security;
alter table public.skates enable row level security;
alter table public.guest_skaters enable row level security;
alter table public.skate_roster enable row level security;
alter table public.join_requests enable row level security;
alter table public.connect_accounts enable row level security;
alter table public.payments enable row level security;
alter table public.notification_log enable row level security;

create policy profiles_select_self on public.profiles
for select to authenticated
using (id = auth.uid() or public.is_admin());

create policy profiles_update_self on public.profiles
for update to authenticated
using (id = auth.uid() or public.is_admin())
with check (id = auth.uid() or public.is_admin());

create policy rinks_read on public.rinks
for select to anon, authenticated
using (true);

create policy rinks_insert on public.rinks
for insert to authenticated
with check (created_by = auth.uid() or public.is_admin());

create policy groups_captain on public.groups
for all to authenticated
using (captain_id = auth.uid() or public.is_admin())
with check (captain_id = auth.uid() or public.is_admin());

create policy contacts_captain on public.contacts
for all to authenticated
using (captain_id = auth.uid() or public.is_admin())
with check (captain_id = auth.uid() or public.is_admin());

create policy skates_captain on public.skates
for all to authenticated
using (captain_id = auth.uid() or public.is_admin())
with check (captain_id = auth.uid() or public.is_admin());

create policy roster_captain on public.skate_roster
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

create policy joins_captain on public.join_requests
for select to authenticated
using (
  public.is_admin() or exists (
    select 1 from public.skates s where s.id = skate_id and s.captain_id = auth.uid()
  )
);

create policy joins_update on public.join_requests
for update to authenticated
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

create policy connect_own on public.connect_accounts
for all to authenticated
using (captain_id = auth.uid() or public.is_admin())
with check (captain_id = auth.uid() or public.is_admin());

create policy payments_read on public.payments
for select to authenticated
using (
  public.is_admin() or exists (
    select 1 from public.skates s where s.id = skate_id and s.captain_id = auth.uid()
  )
);

create policy notifications_read on public.notification_log
for select to authenticated
using (
  public.is_admin()
  or exists (select 1 from public.skates s where s.id = skate_id and s.captain_id = auth.uid())
  or exists (select 1 from public.contacts c where c.id = contact_id and c.captain_id = auth.uid())
);

-- Guest writes, payment inserts, notification inserts, and profile creation
-- go through the service role, which bypasses RLS.

do $$
begin
  alter publication supabase_realtime add table public.skate_roster;
exception
  when undefined_object then null;
  when duplicate_object then null;
end $$;
