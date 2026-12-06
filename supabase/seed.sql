-- Original sample rinks. The full southern New England list is
-- supabase/migrations/20261206150000_southern_new_england_rinks.sql.
-- Sample captain, groups, and skates are created
-- with `npm run seed:sample` because they need Auth users.
insert into public.rinks (id, name, address, city, region, lat, lng) values
  ('11111111-1111-4111-8111-111111111111', 'Thayer Arena', '975 Sandy Lane', 'Warwick', 'RI', 41.7234, -71.4231),
  ('22222222-2222-4222-8222-222222222222', 'West Warwick Civic Center', '100 Factory Street', 'West Warwick', 'RI', 41.6968, -71.5215),
  ('33333333-3333-4333-8333-333333333333', 'Cranston Veterans Memorial Rink', '900 Phenix Avenue', 'Cranston', 'RI', 41.7698, -71.4702),
  ('44444444-4444-4444-8444-444444444444', 'Schneider Arena', '331 Huxley Avenue', 'Providence', 'RI', 41.8434, -71.4378),
  ('55555555-5555-4555-8555-555555555555', 'Dennis M. Lynch Arena', '25 Andrew Ferland Way', 'Pawtucket', 'RI', 41.8678, -71.3855),
  ('66666666-6666-4666-8666-666666666666', 'Boss Ice Arena', '1 Keaney Road', 'Kingston', 'RI', 41.4869, -71.5254),
  ('77777777-7777-4777-8777-777777777777', 'Meehan Auditorium', '225 Hope Street', 'Providence', 'RI', 41.8303, -71.4004),
  ('99999999-9999-4999-8999-999999999999', 'Canton Ice House', '50 Shawmut Road', 'Canton', 'MA', 42.1580, -71.1210),
  ('88888888-8888-4888-8888-888888888888', 'New England Sports Center', '121 Donald Lynch Boulevard', 'Marlborough', 'MA', 42.3406, -71.5918),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Bolton Ice Palace', '145 South Road', 'Bolton', 'CT', 41.7680, -72.4330)
on conflict (id) do nothing;
