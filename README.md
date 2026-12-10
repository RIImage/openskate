# Open Skate

Pickup hockey in Rhode Island, Connecticut, and Massachusetts. Captains run private rosters. Leftover spots go on a public marketplace. Skaters do not create accounts.

The admin creates every captain. There is no public sign-up page.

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
- Skaters request a spot with name and mobile. Email is optional. Status and payment use token links (`/request/[token]`, `/confirm/[token]`). They confirm on the link.

### Create captains

1. Sign in at `/admin`.
2. Enter name, email, mobile, username, and a password you choose. The mobile number receives spot-request texts.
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

3. The link is `https://YOUR_DOMAIN/c/costa`. In production that is `https://openskate.org/c/costa`. `https://open-skate.vercel.app/c/costa` opens the same page.

### Bootstrap the first admin

Preferred:

```bash
# .env.local
ADMIN_BOOTSTRAP_EMAIL=admin@yourdomain.com
ADMIN_BOOTSTRAP_PASSWORD=a-long-password
ADMIN_BOOTSTRAP_NAME=Open Skate Admin
npm run bootstrap:admin
```

Or in the dashboard: add the user, then:

```sql
insert into public.profiles (id, role, full_name, email, username, active, unsubscribe_token)
values (
  'PASTE-USER-UUID',
  'admin',
  'Open Skate Admin',
  'admin@yourdomain.com',
  'admin',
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

Players choose Cash or Venmo when they confirm In or request a spot. Captains mark Paid or Unpaid on the roster. Post a Venmo handle on **Account**, or override it on a skate. Venmo payers see that handle on the confirm page and in email. Older PayPal notes stay stored and are not shown.

## Stripe (later)

Leave `STRIPE_ENABLED=false`. The app does not need Stripe keys, and Connect and Checkout stay hidden.

When card checkout is ready:

1. Create a Stripe account and enable Connect (Express).
2. Set `STRIPE_ENABLED=true`, plus `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, and `STRIPE_WEBHOOK_SECRET`.
3. Optional platform fee: `STRIPE_APPLICATION_FEE_BPS` (100 = 1%).
4. Captains then see **Account → Payouts**. App payers can use Checkout. The charge is a destination charge onto the captain's connected account.

```bash
stripe listen --forward-to localhost:43123/api/webhooks/stripe
```

## Texts (Twilio) and email (Resend)

Players are texted when a captain presses Text confirm links, when a captain sends a blast from the skate page, and when a captain or admin cancels the skate. Pressing Text confirm links again texts the same players again. Team, jersey, roster, payment, and reminder changes do not text or email players. Captains are still texted when someone requests a spot, and when a player texts PAID. Email through Resend is the fallback for those same sends, and only when there is no phone. An SMS opt-out (reply STOP) is not emailed instead.

SMS turns on automatically when `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER` are all set. `SMS_ENABLED=false` forces it off. `SMS_ENABLED=true` forces it on. The sender for this project is `+14015995221`.

The Twilio account is a trial until it is upgraded. Trial accounts only deliver to verified numbers, and an unverified number comes back as a failed send. That failure is logged and shown on the roster. It does not crash the page or undo the action.

In the Twilio console, set the phone number webhook:

- A message comes in: `https://open-skate.vercel.app/api/sms/inbound` (HTTP POST)
- Optional status callback: `https://open-skate.vercel.app/api/sms/status` (HTTP POST)

The app checks `X-Twilio-Signature` against `TWILIO_AUTH_TOKEN` and `NEXT_PUBLIC_APP_URL`. Leave that webhook on `https://open-skate.vercel.app` while `NEXT_PUBLIC_APP_URL` is that origin. Links inside the text use `https://openskate.org`. Replies `IN` / `OUT` (also `YES` / `NO`, `1` / `2`) update that number's latest pending invite. `STOP` or `UNSUBSCRIBE` opts the number out. `START` clears it. `HELP` sends a short reminder. Anything else asks them to use the link in the text.

Apply `supabase/migrations/20261123160000_sms.sql` before relying on texts in production. It makes player email optional, stores one SMS opt-out per phone, and logs every text in `sms_messages`.

## Email (Resend)

Email still sends when the person has no mobile number, or when SMS is switched off.

1. Create a Resend account.
2. Verify a sending domain, or use the test sender `onboarding@resend.dev` (it only delivers to the Resend account owner's email).
3. Add the key locally, not in git:

```bash
# .env.local
RESEND_API_KEY=re_your_key
EMAIL_FROM=Open Skate <onboarding@resend.dev>
```

Restart `npm run dev` after saving `.env.local`.

Messages that still go out:

- Skate invite, each time the captain presses Text confirm links: date and time (Eastern), rink name and address, team (name and jersey color together), personal confirm link. Players marked out are skipped. A later press sends again.
- Cancellation, to everyone on the roster, when a captain or admin cancels the skate.
- Captain blast from the skate page.
- New spot request, to the captain only.
- Password reset codes, and the STOP / HELP / START replies.

Team changes, approvals, declines, receipts, and weekly reminders do not send. `GET /api/cron/weekly-reminders` stays as a no-op, and it is not on the Vercel schedule.

Every email has an unsubscribe link. Opted-out addresses are skipped and logged.

`notification_log` stores channel, status, provider id, and error. On `/admin`, recent rows show whether Resend accepted them.

### Weekly job without Vercel

The route still answers, and it sends nothing:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://127.0.0.1:43123/api/cron/weekly-reminders
```

US local numbers need A2P 10DLC (or a verified toll-free number) before carriers deliver reliably outside a Twilio trial. The trial prefix is added by Twilio, not by this app.

## Vercel

Production is the Vercel project `open-skate` (team Open Skate), linked to this repo. The public site is https://openskate.org. https://open-skate.vercel.app is the same deployment and is not redirected, so old token links keep working. `www.openskate.org` redirects to the apex. Pushes to `main` deploy from Git. The Supabase project is `tsitvmyhaperbaffztrf`.

Node is `22.x` (`engines` in `package.json`). Next.js 16 needs Node 20.9 or newer, and 22.x is what Vercel should use for this app.

Set these in the Vercel project, along with the Supabase URL, anon key, and service role key for `tsitvmyhaperbaffztrf`:

- `DEMO_MODE=false`. With Supabase env set, the app uses Postgres. Do not turn demo mode on in production.
- `STRIPE_ENABLED=false`. Cash and app instructions stay on. Card checkout stays hidden until Stripe is ready.
- `NEXT_PUBLIC_APP_URL` is `https://open-skate.vercel.app` on Production and Preview. Captain, confirm, email, and share links do not use that host: any `*.vercel.app` value is treated as an alias, and those links use `https://openskate.org`. A non-Vercel value (local dev is `http://127.0.0.1:43123`) is still used as the link origin. Twilio signature checks and status callbacks keep using `NEXT_PUBLIC_APP_URL`, so do not point it at `https://openskate.org` until the Twilio console webhook moves there too.
- `SESSION_SECRET`: a long random string.
- `CRON_SECRET`: kept for the weekly-reminder route. That route does not send, and `vercel.json` has no cron schedule.
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER=+14015995221`. Leave `SMS_ENABLED` unset so texts turn on when those three are present. Set `SMS_ENABLED=false` to keep email as the only channel.

Email is on. `RESEND_API_KEY` is set, so an invite, a cancellation, or a captain blast emails through Resend when the person has no mobile number, instead of being logged as a mock send. Other status updates and weekly reminders do not email. `EMAIL_FROM` is `Open Skate <onboarding@resend.dev>`, which the app passes through in that `Name <address>` form. Resend's test sender only delivers to the Resend account owner's address until a domain is verified. To reach captains and skaters, verify a domain in Resend and set `EMAIL_FROM` to an address on that domain, still as `Name <address>`.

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
