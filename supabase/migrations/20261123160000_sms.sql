-- SMS is the primary player channel. Email stays optional and is the fallback when there is no phone.
-- Apply this yourself (SQL editor or supabase db push). The app does not run it.
-- Safe to run once. Re-running the constraint blocks is ignored.

alter table public.guest_skaters alter column email drop not null;
alter table public.join_requests alter column email drop not null;

alter table public.guest_skaters drop constraint if exists guest_skaters_email_key;
alter table public.join_requests drop constraint if exists join_requests_skate_id_email_key;

create unique index if not exists guest_skaters_email_lower_idx
  on public.guest_skaters (lower(email))
  where email is not null;

create unique index if not exists guest_skaters_phone_idx
  on public.guest_skaters (phone)
  where phone is not null;

create unique index if not exists join_requests_skate_email_idx
  on public.join_requests (skate_id, lower(email))
  where email is not null;

create unique index if not exists join_requests_skate_phone_idx
  on public.join_requests (skate_id, phone)
  where phone is not null;

create index if not exists skate_roster_phone_idx
  on public.skate_roster (phone)
  where phone is not null;

do $$
begin
  alter table public.join_requests
    add constraint join_requests_phone_e164
    check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.guest_skaters
    add constraint guest_skaters_contact_present
    check (email is not null or phone is not null);
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.join_requests
    add constraint join_requests_contact_present
    check (email is not null or phone is not null);
exception
  when duplicate_object then null;
end $$;

-- One opt-out row per phone. STOP sets opted_out and opted_out_at. START clears both.
create table if not exists public.sms_opt_outs (
  phone text primary key,
  opted_out boolean not null default false,
  opted_out_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint sms_opt_outs_phone_e164 check (phone ~ '^\+[1-9][0-9]{7,14}$')
);

create table if not exists public.sms_messages (
  id uuid primary key default gen_random_uuid(),
  direction text not null check (direction in ('inbound', 'outbound')),
  from_phone text,
  to_phone text,
  body text not null,
  twilio_sid text,
  status text not null,
  skate_id uuid references public.skates (id) on delete set null,
  roster_id uuid references public.skate_roster (id) on delete set null,
  contact_id uuid references public.contacts (id) on delete set null,
  join_request_id uuid references public.join_requests (id) on delete set null,
  error text,
  created_at timestamptz not null default now()
);

create index if not exists sms_messages_created_idx on public.sms_messages (created_at desc);
create index if not exists sms_messages_roster_idx on public.sms_messages (roster_id, created_at desc);
create index if not exists sms_messages_to_phone_idx on public.sms_messages (to_phone, created_at desc);
create unique index if not exists sms_messages_sid_idx on public.sms_messages (twilio_sid) where twilio_sid is not null;

alter table public.sms_opt_outs enable row level security;
alter table public.sms_messages enable row level security;

drop policy if exists sms_messages_captain_read on public.sms_messages;
create policy sms_messages_captain_read on public.sms_messages
for select to authenticated
using (
  public.is_admin()
  or exists (
    select 1 from public.skates s
    where s.id = skate_id and s.captain_id = auth.uid()
  )
);

drop policy if exists sms_opt_outs_captain_read on public.sms_opt_outs;
create policy sms_opt_outs_captain_read on public.sms_opt_outs
for select to authenticated
using (
  public.is_admin()
  or exists (
    select 1 from public.contacts c
    where c.captain_id = auth.uid() and c.phone = sms_opt_outs.phone
  )
  or exists (
    select 1 from public.skate_roster r
    join public.skates s on s.id = r.skate_id
    where s.captain_id = auth.uid() and r.phone = sms_opt_outs.phone
  )
  or exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.phone = sms_opt_outs.phone
  )
);

-- Inserts and updates go through the service role (notify + Twilio webhooks), which bypasses RLS.
