-- In-app chat for one skate. Messages stay on the skate page.
-- This table is not a notification channel: no SMS, email, or push is sent from it.
-- Safe to run more than once.

create table if not exists public.skate_messages (
  id uuid primary key default gen_random_uuid(),
  skate_id uuid not null references public.skates (id) on delete cascade,
  author_kind text not null check (author_kind in ('captain', 'admin', 'player')),
  author_profile_id uuid references public.profiles (id) on delete set null,
  author_roster_id uuid references public.skate_roster (id) on delete set null,
  author_name text not null,
  body text not null,
  created_at timestamptz not null default now(),
  constraint skate_messages_author_name_visible check (
    char_length(btrim(author_name)) between 1 and 80
    and author_name !~* '^anonymous$'
    and position('@' in author_name) = 0
  ),
  constraint skate_messages_body_length check (char_length(body) between 1 and 1000)
);

comment on table public.skate_messages is
  'One chat thread per skate. In-app only. Do not use for SMS, email, or push.';

create index if not exists skate_messages_skate_created_idx
  on public.skate_messages (skate_id, created_at);

create index if not exists skate_messages_author_roster_idx
  on public.skate_messages (author_roster_id);

create index if not exists skate_messages_author_profile_idx
  on public.skate_messages (author_profile_id);

alter table public.skate_messages enable row level security;

-- New public tables are not exposed to the Data API until granted.
-- Players have no Auth user, so anon gets nothing. The server uses service_role
-- after it checks the roster token. Captains and admins read and delete with their session.
revoke all on table public.skate_messages from public, anon, authenticated, service_role;
grant select, delete on table public.skate_messages to authenticated;
grant select, insert, delete on table public.skate_messages to service_role;

drop policy if exists skate_messages_select_staff on public.skate_messages;
create policy skate_messages_select_staff
  on public.skate_messages
  for select
  to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1
      from public.skates as s
      where s.id = skate_id
        and s.captain_id = (select auth.uid())
    )
  );

drop policy if exists skate_messages_delete_staff on public.skate_messages;
create policy skate_messages_delete_staff
  on public.skate_messages
  for delete
  to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1
      from public.skates as s
      where s.id = skate_id
        and s.captain_id = (select auth.uid())
    )
  );

create or replace function public.enforce_skate_message_author()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.author_kind = 'player' then
    if new.author_roster_id is null or new.author_profile_id is not null then
      raise exception 'invalid player author';
    end if;
  elsif new.author_kind in ('captain', 'admin') then
    if new.author_profile_id is null or new.author_roster_id is not null then
      raise exception 'invalid staff author';
    end if;
  else
    raise exception 'invalid author kind';
  end if;
  return new;
end;
$$;

create or replace function public.enforce_skate_message_rate()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  recent integer;
begin
  if new.author_kind = 'player' then
    select count(*) into recent
    from public.skate_messages
    where skate_id = new.skate_id
      and author_roster_id = new.author_roster_id
      and created_at > now() - interval '1 minute';
  else
    select count(*) into recent
    from public.skate_messages
    where skate_id = new.skate_id
      and author_profile_id = new.author_profile_id
      and created_at > now() - interval '1 minute';
  end if;
  if recent >= 8 then
    raise exception 'chat rate limit';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_skate_message_author() from public, anon, authenticated;
revoke all on function public.enforce_skate_message_rate() from public, anon, authenticated;
grant execute on function public.enforce_skate_message_author() to service_role;
grant execute on function public.enforce_skate_message_rate() to service_role;

drop trigger if exists skate_messages_author on public.skate_messages;
create trigger skate_messages_author
  before insert on public.skate_messages
  for each row execute function public.enforce_skate_message_author();

drop trigger if exists skate_messages_rate on public.skate_messages;
create trigger skate_messages_rate
  before insert on public.skate_messages
  for each row execute function public.enforce_skate_message_rate();

notify pgrst, 'reload schema';
