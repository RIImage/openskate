# Open Skate — v1 plan

Pickup hockey management and a local open-spot marketplace for Joseph Morel in East Greenwich, RI. This document is the v1 decision record. The web app ships now. A React Native + Expo app can follow later and should import `shared/` for types, geo, roster rules, and email templates.

## Account model (locked)

There is **no public registration** and **no sign-up page**. The app never calls `supabase.auth.signUp`.

Supabase self-signup must be turned off:

- Dashboard: Authentication → Sign In / Providers → Email → disable “Allow new users to sign up” (older UI: “Enable sign ups”).
- Local CLI: in `supabase/config.toml`, set `[auth] enable_signup = false`.

Roles live on `profiles.role`: `admin` or `captain`. A person with an Auth user but no profile is signed out. That is a backstop if signup is left on by mistake.

**Joseph is the admin.** He is the only person who creates captain accounts.

- Bootstrap the first admin with `npm run bootstrap:admin` (service role) or with the SQL in the README after adding the user in the Supabase dashboard.
- `/admin` is the admin screen. It asks for email and password. It does not offer account creation for the public.
- From `/admin`, Joseph creates a captain with name, email, username/slug, and a password he chooses. The server calls the Supabase Auth admin API with the service role key. The service role never ships to the browser.
- He can reset a captain’s password, deactivate or reactivate the captain, and copy the captain’s link.
- Deactivated captains cannot sign in, and their skates drop off the marketplace.

**Each captain has one shareable URL:** `NEXT_PUBLIC_APP_URL/c/[slug]`. Opening it shows a login for that captain. They sign in with the email or username and the password Joseph set, and land on `/app`. A matching `?t=` invite token still opens the same login. A wrong token does not.

**Skaters do not get accounts in v1.** To request an open spot they enter name and mobile. Email is optional. The app stores a guest row keyed by phone, or by email when that is all they gave. Status, payment, and roster confirmations use tokenized links (`/request/[token]`, `/confirm/[token]`) and IN/OUT texts.

## Product

Captains create groups and skates (date and time, rink with address and lat/lng, price per spot, total spots, skill A/B/C/D/Mixed). They keep contacts (name, phone, email), mark each player In / Out / Pending per skate, and assign one team per player. A team is a name plus a jersey color that the captain configures for that skate (for example White and Dark). One team captain per team.

A contact can be flagged as a **regular** in a group. Weekly reminder texts are off. The old on/off switch no longer sends.

Opening a skate to the public lists the spots still left (total minus everyone who is not Out). The marketplace is public. Default search is a 40-mile radius from East Greenwich (41.6629, -71.4495), which covers Rhode Island, eastern Connecticut, and southern and eastern Massachusetts. Filters are skill and distance.

A skater requests a spot. The captain approves or declines. Approval holds a roster row until the skater pays. Payment uses Stripe Checkout. The webhook marks the roster row paid and In.

Roster players confirm In or Out from their personal link. No account.

## Notifications (SMS first, email fallback)

Texts go out through Twilio when the recipient has a phone and SMS is enabled. Resend remains the fallback when there is no phone, and when SMS is explicitly off. Opted-out numbers are not emailed.

`notify()` is channel-agnostic: a recipient, a template, and data. The email provider is Resend. When `RESEND_API_KEY` is missing, the app still runs and writes a `mock_sent` row to `notification_log` so local development has a record.

`SMS_ENABLED` defaults on when `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER` are set. The Twilio client is server-only. Push is still a no-op hook for Expo later.

Messages that still go out, by text or by email when there is no phone:

- Skate invite, each time the captain presses Text confirm links: date and time (Eastern), rink name and address, team (name and jersey color), team captain when set, payment choice, and a personal `/confirm/[token]` link. Pressing the button again sends again.
- A cancellation to everyone on the roster when a captain or admin cancels the skate.
- A blast the captain sends from the skate page.
- Marketplace request, to the captain only.
- Password reset codes, and STOP / HELP / START replies.

Accepted, declined, team change, payment receipt, and weekly reminder messages do not send. `GET /api/cron/weekly-reminders` is a no-op and is not scheduled.

Every email includes an unsubscribe link. `/unsubscribe/[token]` sets `email_opt_out`. Opted-out addresses are not mailed again. The attempt is logged as `opted_out`.

`notification_log` stores channel, template, recipient, status, provider, provider id, and error.

The per-skate action is **Text confirm links**. It sends SMS when the player has a phone, and email when they do not.

## Payments

Players choose **Cash** (pay at the rink) or **App** (Venmo, PayPal, Apple Cash, or later in-app Stripe). The choice is stored as `payment_method` on the join request and the roster row. Roster players pick when they confirm In. Marketplace skaters pick when they request a spot.

Captains see the method on the roster, mark each player Paid or Unpaid by hand, and get a per-skate summary: paid count, cash still due, app still due, and total collected. Waived regulars are not counted as money collected.

Captains can post app instructions on their account, and optionally override them on a skate. App payers see that text on the confirm page, the request page, and in the email.

Stripe Connect and Checkout stay in the code and stay **off** unless `STRIPE_ENABLED=true`. With the flag off, the app builds and runs with no Stripe keys. Connect onboarding and Checkout are hidden. When Joseph turns the flag on and adds the Stripe keys, destination charges and the webhook at `/api/webhooks/stripe` work as before. `STRIPE_APPLICATION_FEE_BPS` is optional (basis points, default 0).

## Data and access

Postgres via Supabase. Migrations in `supabase/migrations` create profiles, rinks, groups, contacts, skates, skate_roster, guest_skaters, join_requests, payments, connect_accounts, and notification_log, plus RLS.

Geo search is the `list_open_skates(lat, lng, miles, skill)` RPC. It uses the `earthdistance` extension and returns only public fields. The demo store uses the same radius rule with haversine in `shared/geo.ts`.

Realtime: `skate_roster` is added to the `supabase_realtime` publication. The roster screen subscribes with the captain’s session when Supabase is configured, and refreshes on an interval in demo mode.

RLS is the database backstop. Guest token flows and the Auth admin API use the service role on the server. Captains’ normal reads and writes use the signed-in user so RLS applies.

When Supabase env vars are absent, the app uses a local JSON demo store so every page renders. Do not deploy demo mode.

## Web app

Next.js App Router, TypeScript, Tailwind, mobile-first. Captains are expected to use a phone. Shared domain code lives in `shared/` so a future Expo app can reuse it.

Main routes:

- `/` marketplace
- `/skates/[id]` public skate and request form
- `/request/[token]` status and pay
- `/confirm/[token]` In / Out
- `/unsubscribe/[token]`
- `/c/[slug]` captain login
- `/app` captain home, roster, people, requests, Connect
- `/admin` captain management

## Roadmap

1. **Now — web MVP.** Demo mode for local use. Supabase, Resend, and Vercel for production. Cash and app payments. Stripe stays off.
2. **Go-live for Joseph.** Create the Supabase project, disable signup, bootstrap the admin, Resend domain (or `onboarding@resend.dev` while testing), Vercel env and cron. Stripe Connect is a later switch (`STRIPE_ENABLED=true`).
3. **Later — Expo app.** Reuse `shared/` types, geo, roster rules, and templates. Add Expo push through the existing push hook.
4. **SMS.** Twilio is the primary channel. Trial accounts can only text verified numbers. US local numbers need A2P 10DLC (or a verified toll-free number) for reliable delivery. Apply `supabase/migrations/20261123160000_sms.sql` and set the inbound webhook to `/api/sms/inbound`.

## Out of scope for v1

Public signup, skater accounts, in-app chat, and native apps.
