-- Ice for rent: open ice a rink can rent out (not public skating).
--   posted: a rink's staff submitted it on /ice/post. It starts pending until an admin approves it.
--   admin:  an admin entered it.
--   scrape: read from a rink's own calendar where the rink clearly marks the slot open.
-- Safe to run more than once.

create table if not exists public.ice_slots (
  id uuid primary key default gen_random_uuid(),
  rink_id uuid not null references public.rinks(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz,
  price_text text check (price_text is null or char_length(price_text) <= 40),
  contact_name text check (contact_name is null or char_length(contact_name) <= 60),
  -- Phone, email or booking link teams use to book. Public once the slot is open.
  contact text check (contact is null or char_length(contact) <= 300),
  notes text check (notes is null or char_length(notes) <= 300),
  status text not null default 'open' check (status in ('pending', 'open', 'booked', 'hidden')),
  source text not null check (source in ('posted', 'admin', 'scrape')),
  source_url text,
  -- Feed key for scraped slots, so a rerun updates the same row. Null for posted slots.
  external_key text,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  unique (rink_id, external_key)
);

create index if not exists ice_slots_starts_idx on public.ice_slots (starts_at);
create index if not exists ice_slots_status_idx on public.ice_slots (status, starts_at);

alter table public.ice_slots enable row level security;

-- Anyone can read open slots. Pending posts, booked and hidden slots are admin-only.
-- All writes go through the service role (server actions and the scraper), or an admin signed in.
drop policy if exists ice_slots_read on public.ice_slots;
create policy ice_slots_read on public.ice_slots
for select to anon, authenticated
using (status = 'open' or public.is_admin());

drop policy if exists ice_slots_admin on public.ice_slots;
create policy ice_slots_admin on public.ice_slots
for all to authenticated
using (public.is_admin())
with check (public.is_admin());
