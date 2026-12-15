-- Season pass holders are added to every new skate in their group, already marked paid for the season.
alter table public.contacts add column if not exists season_pass boolean not null default false;

-- Anyone already marked "Paid for season" on a roster gets the pass on their contact.
update public.contacts c
set season_pass = true
where exists (
  select 1 from public.skate_roster r
  where r.contact_id = c.id and r.payment_status = 'season'
);
