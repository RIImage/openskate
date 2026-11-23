-- Per-captain player charges. Outstanding balance is the sum of unpaid rows.
-- One row per roster spot, so a player is not charged twice for the same skate.
-- Apply this yourself. The app does not run it.
-- Safe to re-run the inserts; the roster unique index stops a second charge.

create table if not exists public.charges (
  id uuid primary key default gen_random_uuid(),
  captain_id uuid not null references public.profiles (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete set null,
  roster_id uuid references public.skate_roster (id) on delete cascade,
  skate_id uuid not null references public.skates (id) on delete cascade,
  amount_cents integer not null check (amount_cents >= 0),
  status text not null check (status in ('unpaid', 'paid', 'waived', 'void')),
  payment_method text check (payment_method is null or payment_method in ('cash', 'app')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists charges_roster_idx on public.charges (roster_id) where roster_id is not null;
create index if not exists charges_captain_status_idx on public.charges (captain_id, status);
create index if not exists charges_contact_idx on public.charges (contact_id, status);

drop trigger if exists charges_touch on public.charges;
create trigger charges_touch before update on public.charges
for each row execute function public.touch_updated_at();

create table if not exists public.payment_reminders (
  id uuid primary key default gen_random_uuid(),
  captain_id uuid not null references public.profiles (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  channel text not null,
  sent_at timestamptz not null default now()
);

create index if not exists payment_reminders_contact_idx on public.payment_reminders (contact_id, sent_at desc);

alter table public.charges enable row level security;
alter table public.payment_reminders enable row level security;

drop policy if exists charges_captain on public.charges;
create policy charges_captain on public.charges
for all to authenticated
using (captain_id = auth.uid() or public.is_admin())
with check (captain_id = auth.uid() or public.is_admin());

drop policy if exists payment_reminders_captain on public.payment_reminders;
create policy payment_reminders_captain on public.payment_reminders
for all to authenticated
using (captain_id = auth.uid() or public.is_admin())
with check (captain_id = auth.uid() or public.is_admin());

-- Link accepted players who are not already contacts, matching this captain's phone then email.
do $$
declare
  row record;
  matched uuid;
begin
  for row in
    select sr.id, sr.full_name, sr.email, sr.phone, sr.player_role, s.captain_id
    from public.skate_roster sr
    join public.skates s on s.id = sr.skate_id
    where sr.contact_id is null
      and sr.status = 'in'
      and (sr.phone is not null or sr.email is not null)
  loop
    select c.id into matched
    from public.contacts c
    where c.captain_id = row.captain_id
      and (
        (row.phone is not null and c.phone = row.phone)
        or (row.email is not null and lower(c.email) = lower(row.email))
      )
    order by case when row.phone is not null and c.phone = row.phone then 0 else 1 end
    limit 1;

    if matched is null then
      insert into public.contacts (captain_id, full_name, email, phone, is_goalie, is_regular, unsubscribe_token)
      values (
        row.captain_id,
        row.full_name,
        row.email,
        row.phone,
        row.player_role = 'goalie',
        false,
        encode(gen_random_bytes(18), 'hex')
      )
      returning id into matched;
    end if;

    update public.skate_roster set contact_id = matched where id = row.id and contact_id is null;
  end loop;
end $$;

-- Existing In players who are not paid and not waived become unpaid charges.
insert into public.charges (captain_id, contact_id, roster_id, skate_id, amount_cents, status, payment_method)
select
  s.captain_id,
  sr.contact_id,
  sr.id,
  sr.skate_id,
  case
    when sr.player_role = 'goalie' and s.goalie_price_mode = 'same' then s.price_cents
    when sr.player_role = 'goalie' and s.goalie_price_mode = 'custom' then s.goalie_price_cents
    when sr.player_role = 'goalie' then 0
    else s.price_cents
  end,
  'unpaid',
  sr.payment_method
from public.skate_roster sr
join public.skates s on s.id = sr.skate_id
where sr.status = 'in'
  and sr.payment_status in ('unpaid', 'pending')
  and case
    when sr.player_role = 'goalie' and s.goalie_price_mode = 'same' then s.price_cents
    when sr.player_role = 'goalie' and s.goalie_price_mode = 'custom' then s.goalie_price_cents
    when sr.player_role = 'goalie' then 0
    else s.price_cents
  end > 0
  and not exists (select 1 from public.charges c where c.roster_id = sr.id);
