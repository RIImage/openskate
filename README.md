# Open Skate

Pickup hockey for East Greenwich, Rhode Island. Captains run private rosters. Leftover spots go on a public marketplace. Skaters do not create accounts.

Joseph Morel is the admin. He creates every captain. There is no public sign-up page.

## Run it locally

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:43123](http://127.0.0.1:43123).

With Supabase env vars empty, the app uses a local demo store (`data/demo-db.json`, gitignored). Pages render without Stripe or Resend. Email is logged on `/admin` until `RESEND_API_KEY` is set.

Local demo sign-in (demo mode only):

- Admin: `joseph.morel@openskate.demo` / `demo-admin` at `/admin`
- Captain Dana Ricci: `/c/ricci` with `dana.ricci@openskate.demo` / `demo-captain`

Do not deploy demo mode. Set Supabase keys and `SESSION_SECRET` before production.

## Account model

- No registration UI. The app never calls `signUp`.
- Disable Supabase self-signup (see below) before go-live.
- Roles are `admin` and `captain` on `profiles`.
- Each captain has one link: `NEXT_PUBLIC_APP_URL/c/[slug]`. Opening it shows that captain's sign-in. A correct email and password continues to their dashboard at `/app`. An old `?t=` token still works when it matches.
- Skaters request a spot with name and email. Status and payment use token links (`/request/[token]`, `/confirm/[token]`).

### Create captains

1. Sign in at `/admin`.
2. Enter name, email, username, and a password you choose.
3. Copy the link and password. That screen is temporary.
4. Send them to the link. They sign in with the email and password you set.
5. From the same page you can reset a password, deactivate a captain, or copy the link again.

The server creates the Auth user with the Supabase service role. The service role key is never sent to the browser.

### Same thing in the Supabase dashboard

1. Authentication → Users → Add user. Email, password, auto-confirm. Copy the UUID.
2. SQL editor:

```sql
insert into public.profiles (id, role, full_name, email, username, invite_token, active, unsubscribe_token)
values (
  'PASTE-USER-UUID',
  'captain',
  'Alex Costa',
  'alex@example.com',
  'costa',
  encode(gen_random_bytes(18), 'hex'),
  true,
  encode(gen_random_bytes(18), 'hex')
);
```

3. The link is `https://YOUR_DOMAIN/c/costa`. In production that is `https://open-skate.vercel.app/c/costa`.

### Bootstrap the first admin

Preferred:

```bash
# .env.local
ADMIN_BOOTSTRAP_EMAIL=joseph@yourdomain.com
ADMIN_BOOTSTRAP_PASSWORD=a-long-password
ADMIN_BOOTSTRAP_NAME=Joseph Morel
npm run bootstrap:admin
```

Or in the dashboard: add the user, then:

```sql
insert into public.profiles (id, role, full_name, email, username, active, unsubscribe_token)
values (
  'PASTE-USER-UUID',
  'admin',
  'Joseph Morel',
  'joseph@yourdomain.com',
  'joseph',
  true,
  encode(gen_random_bytes(18), 'hex')
);
```

Turn off public sign-up:

- Dashboard: Authentication → Sign In / Providers → Email → disable “Allow new users to sign up” (older UI: “Enable sign ups”).
- Local CLI, in `supabase/config.toml`:

```toml
[auth]
enable_signup = false
```

A person who somehow gets an Auth user without a profile is signed out.

## Supabase

```bash
# Install the Supabase CLI, then from this repo:
supabase init   # if you do not already have config.toml
# set enable_signup = false as above
supabase start
supabase db reset   # runs migrations and supabase/seed.sql (rinks)
```

Then:

```bash
npm run bootstrap:admin
npm run seed:sample
```

`npm run seed:sample` creates Dana Ricci, a group, a contact, and a Thursday skate. The password defaults to `demo-captain` (override with `SAMPLE_CAPTAIN_PASSWORD`).

Migrations live in `supabase/migrations`. They create profiles, rinks, groups, contacts, skates, roster, guests, join requests, payments, Connect accounts, and `notification_log`, plus RLS. Open spots use `list_open_skates` (earthdistance, miles from a lat/lng). `skate_roster` is added to the realtime publication.

Hosted project: create a project, run the migration SQL (or `supabase link` and `supabase db push`), then the bootstrap and sample commands with the hosted URL and service role key.

## Payments

Players choose Cash or App when they confirm In or request a spot. Captains mark Paid or Unpaid on the roster. Post Venmo, PayPal, or Apple Cash instructions on **Account**, or override them on a skate. App payers see those instructions on the confirm page and in email.

## Stripe (later)

Leave `STRIPE_ENABLED=false`. The app does not need Stripe keys, and Connect and Checkout stay hidden.

When Joseph is ready:

1. Create a Stripe account and enable Connect (Express).
2. Set `STRIPE_ENABLED=true`, plus `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, and `STRIPE_WEBHOOK_SECRET`.
3. Optional platform fee: `STRIPE_APPLICATION_FEE_BPS` (100 = 1%).
4. Captains then see **Account → Payouts**. App payers can use Checkout. The charge is a destination charge onto the captain's connected account.

```bash
stripe listen --forward-to localhost:43123/api/webhooks/stripe
```

## Email (Resend)

v1 is email only.

1. Create a Resend account.
2. Verify a sending domain, or use the test sender `onboarding@resend.dev` (it only delivers to the Resend account owner's email).
3. Add the key locally, not in git:

```bash
# .env.local
RESEND_API_KEY=re_your_key
EMAIL_FROM=Open Skate <onboarding@resend.dev>
```

Restart `npm run dev` after saving `.env.local`.

Messages:

- Skate invite: date and time (Eastern), rink name and address, team (name and jersey color together), personal confirm link.
- Marketplace request, approval, decline.
- Team change.
- Payment receipt.
- Weekly reminder to a group's regulars. Each group has an on/off switch. Each contact has a Regular flag. Vercel Cron calls `GET /api/cron/weekly-reminders` Mondays at 13:00 UTC. Captains can also send it from People.

Every email has an unsubscribe link. Opted-out addresses are skipped and logged.

`notification_log` stores channel, status, provider id, and error. On `/admin`, recent rows show whether Resend accepted them.

### Weekly job without Vercel

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://127.0.0.1:43123/api/cron/weekly-reminders
```

Supabase `pg_cron` + `pg_net` can hit the same URL. Set `CRON_SECRET` in both places.

### SMS later

Not part of v1. There is no Twilio package and no SMS control in the UI. `notify()` can take an `sms` channel later. `SMS_ENABLED` defaults off. When you add it, US local numbers need A2P 10DLC (or a verified toll-free number). Trial accounts only text verified numbers and prefix the body.

## Vercel

Production is the Vercel project `open-skate` (team Open Skate) at https://open-skate.vercel.app, linked to this repo. Pushes to `main` deploy from Git. The Supabase project is `tsitvmyhaperbaffztrf`.

Node is `22.x` (`engines` in `package.json`). Next.js 16 needs Node 20.9 or newer, and 22.x is what Vercel should use for this app.

Set these in the Vercel project, along with the Supabase URL, anon key, and service role key for `tsitvmyhaperbaffztrf`:

- `DEMO_MODE=false`. With Supabase env set, the app uses Postgres. Do not turn demo mode on in production.
- `STRIPE_ENABLED=false`. Cash and app instructions stay on. Card checkout stays hidden until Stripe is ready.
- `NEXT_PUBLIC_APP_URL=https://open-skate.vercel.app`. Captain, confirm, and email links use that origin. If it is missing at runtime, links use `https://` plus `VERCEL_PROJECT_PRODUCTION_URL`, then `VERCEL_URL`, then the request host. `http://127.0.0.1:43123` is only the local-dev fallback and is never used in production.
- `SESSION_SECRET`: a long random string.
- `CRON_SECRET`: Vercel Cron calls `GET /api/cron/weekly-reminders` from `vercel.json` on Mondays at 13:00 UTC (`0 13 * * 1`) and sends `Authorization: Bearer <CRON_SECRET>`.

Email is on. `RESEND_API_KEY` is set, so invites, status updates, and weekly reminders send through Resend instead of being logged as mock sends. `EMAIL_FROM` is `Open Skate <onboarding@resend.dev>`, which the app passes through in that `Name <address>` form. Resend's test sender only delivers to the Resend account owner's address until a domain is verified. To reach captains and skaters, verify a domain in Resend and set `EMAIL_FROM` to an address on that domain, still as `Name <address>`.

## Tests

```bash
npm test
npm run lint
npm run build
```

Unit tests cover distance, roster spots, weekly-recipient rules, and the invite email body. They do not call Resend, Stripe, or Supabase.

## What this build verified

- `npm test` for geo, roster, phone, time, and email templates.
- `npm run lint` and `npm run build`.
- Demo mode pages: marketplace, request form, captain login, dashboard, roster, invite preview, and the admin captain form.

Not verified against a live Supabase project, Stripe account, or Resend delivery. Add `RESEND_API_KEY` and send yourself an invite (the `onboarding@resend.dev` sender only reaches the Resend account owner) to confirm delivery.
