-- "Paid for season": a roster payment status that settles the skate with no charge.
-- Safe to run more than once.
alter table public.skate_roster drop constraint if exists skate_roster_payment_status_check;
alter table public.skate_roster
  add constraint skate_roster_payment_status_check
  check (payment_status in ('unpaid', 'pending', 'paid', 'refunded', 'waived', 'season'));
