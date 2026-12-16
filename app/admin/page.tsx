import Link from "next/link";
import { redirect } from "next/navigation";
import { createCaptainAction, deleteSkateAction, dismissFlash, loginAdmin, logout, resetCaptainPassword, setCaptainActive, updateAccountNameEmail } from "@/app/actions";
import { Notice } from "@/components/brand";
import { ConfirmAction } from "@/components/confirm-action";
import { CopyButton, StateForm, SubmitButton } from "@/components/bits";
import { Mark } from "@/components/brand";
import { Input, Label } from "@/components/ui/input";
import { appUrl, isDemoMode } from "@/lib/env";
import { formatPhone } from "@/shared/phone";
import { formatWhenCard } from "@/shared/time";
import { smsEnabled } from "@/shared/sms";
import { getRepo } from "@/lib/repo";
import { readFlash } from "@/lib/session";
import { one } from "@/lib/query";
import { DEMO_ADMIN } from "@/shared/sample";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const notice = one((await searchParams).notice);
  const repo = await getRepo();
  const icePending = await repo.countPendingIceSlots().catch(() => 0);
  const profile = await repo.currentProfile();
  const flash = await readFlash();

  if (!profile || profile.role !== "admin") {
    if (profile) redirect("/app");
    return (
      <main className="ice-sheet grid min-h-screen place-items-center px-4 py-10">
        <div className="w-full max-w-md rounded-3xl bg-white p-6">
          <div className="flex items-center gap-3">
            <Mark />
            <div>
              <p className="font-display text-3xl uppercase leading-none">Open Skate</p>
              <p className="text-sm text-slate-500">Admin</p>
            </div>
          </div>
          <h1 className="mt-6 text-2xl font-semibold">Sign in</h1>
          <p className="mt-1 text-sm text-slate-600">Open Skate admin account. There is no registration page.</p>
          {notice ? (
            <div className="mt-4">
              <Notice text={notice} />
            </div>
          ) : null}
          <StateForm action={loginAdmin} className="mt-5 grid gap-3">
            <div className="grid gap-1">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" autoComplete="email" required />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="current-password">Password</Label>
              <Input id="current-password" name="current-password" type="password" autoComplete="current-password" required />
            </div>
            <SubmitButton pendingLabel="Signing in…">Sign in</SubmitButton>
          </StateForm>
          <Link href="/reset" className="mt-4 inline-flex min-h-11 items-center text-base font-semibold text-glacier">
            Forgot password?
          </Link>
          {isDemoMode() ? (
            <p className="mt-4 rounded-2xl bg-ice px-3 py-2 text-xs text-slate-700">
              Local demo: {DEMO_ADMIN.email} / {DEMO_ADMIN.password}
            </p>
          ) : null}
        </div>
      </main>
    );
  }

  const captains = await repo.listCaptains();
  const skates = await repo.listAllSkates();
  const origin = await appUrl();
  const log = await repo.listNotifications({ limit: 12 });
  const resendOn = Boolean(process.env.RESEND_API_KEY);
  const textsOn = smsEnabled(process.env);

  return (
    <main className="mx-auto grid w-full min-w-0 max-w-3xl gap-5 overflow-x-clip px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-5xl uppercase leading-none">Admin</h1>
        <div className="flex items-center gap-3">
          <Link href="/admin/rinks" className="text-sm font-semibold text-glacier">
            Rink schedules
          </Link>
          <Link href="/admin/ice" className="text-sm font-semibold text-glacier">
            Ice for rent{icePending > 0 ? ` (${icePending} to review)` : ""}
          </Link>
          <Link href="/admin/password" className="text-sm font-semibold">
            Change password
          </Link>
          <form action={logout}>
            <SubmitButton variant="outline" size="sm" pendingLabel="…">
              Sign out
            </SubmitButton>
          </form>
        </div>
      </div>
      <Notice text={notice} />
      {flash?.kind === "captain_created" ? (
        <section className="rounded-3xl bg-ice p-4">
          <h2 className="font-semibold">Captain created — copy this once</h2>
          <p className="mt-1 text-sm">
            {flash.name} · {flash.email}
          </p>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Captain link</p>
          <p className="mt-1 break-all font-mono text-sm">{flash.link}</p>
          <div className="mt-2">
            <CopyButton value={flash.link} label="Copy link" />
          </div>
          <p className="mt-3 text-sm">
            Password: <span className="font-mono">{flash.password}</span>
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyButton value={`${flash.link}\nEmail: ${flash.email}\nPassword: ${flash.password}`} label="Copy link and password" />
            <form action={dismissFlash}>
              <SubmitButton variant="ghost" size="sm" pendingLabel="…">
                Done
              </SubmitButton>
            </form>
          </div>
        </section>
      ) : null}
      {flash?.kind === "password_reset" ? (
        <section className="rounded-3xl bg-ice p-4">
          <h2 className="font-semibold">New password for {flash.name}</h2>
          <p className="mt-1 font-mono text-sm">{flash.password}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyButton value={flash.password} label="Copy password" />
            <form action={dismissFlash}>
              <SubmitButton variant="ghost" size="sm" pendingLabel="…">
                Done
              </SubmitButton>
            </form>
          </div>
        </section>
      ) : null}
      <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Skates</h2>
          <Link href="/app/skates/new" className="text-sm font-semibold text-glacier">
            New skate
          </Link>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Your skates are owned by this admin account. You can also open any captain&apos;s skate. Captains still only see their own.
        </p>
        {skates.length === 0 ? <p className="mt-3 text-sm text-slate-500">No skates yet.</p> : null}
        <ul className="mt-3 grid gap-2">
          {skates.map((skate) => (
            <li key={skate.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-ice px-3 py-3">
              <div>
                <p className="font-semibold">{skate.title}</p>
                <p className="text-xs text-slate-600">
                  {formatWhenCard(skate.startsAt)} · {skate.rink.name} · {skate.captainName} · {skate.status}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/app/skates/${skate.id}`} className="text-sm font-semibold text-glacier">
                  Roster
                </Link>
                <Link href={`/app/skates/${skate.id}/edit`} className="text-sm font-semibold text-glacier">
                  Edit
                </Link>
                <ConfirmAction
                  action={deleteSkateAction}
                  fields={{ skateId: skate.id }}
                  label="Delete…"
                  size="sm"
                  variant="ghost"
                  question={<p className="font-semibold">Delete {skate.title} ({formatWhenCard(skate.startsAt)}) and its roster for good? Nobody is texted.</p>}
                  confirmLabel="Yes, delete it"
                  pendingLabel="Deleting…"
                />
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h2 className="text-lg font-semibold">Your account</h2>
        <p className="mt-1 text-sm text-slate-600">This is the admin sign-in. Changing the email updates Supabase auth. The password stays the same.</p>
        <form action={updateAccountNameEmail} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input type="hidden" name="id" value={profile.id} />
          <Input name="fullName" defaultValue={profile.fullName} aria-label="Your name" required />
          <Input name="email" type="email" defaultValue={profile.email} aria-label="Your email" required />
          <SubmitButton size="sm" variant="outline" pendingLabel="Saving…">
            Save
          </SubmitButton>
        </form>
      </section>
      <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h2 className="text-lg font-semibold">Create a captain</h2>
        <p className="mt-1 text-sm text-slate-600">You set the password. They sign in only from the link you copy. No public sign-up.</p>
        <StateForm action={createCaptainAction} className="mt-4 grid gap-3">
          <div className="grid gap-1">
            <Label htmlFor="fullName">Name</Label>
            <Input id="fullName" name="fullName" required />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" required />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="phone">Mobile</Label>
            <Input id="phone" name="phone" type="tel" autoComplete="tel" placeholder="(401) 555-1234" required />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="username">Username / slug</Label>
            <Input id="username" name="username" placeholder="ricci" required />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="new-password">Password</Label>
            <Input id="new-password" name="password" type="text" minLength={8} autoComplete="new-password" required />
          </div>
          <SubmitButton pendingLabel="Creating…">Create captain</SubmitButton>
        </StateForm>
      </section>
      <ul className="grid gap-3">
        {captains.map((captain) => {
          const link = captain.username ? `${origin}/c/${captain.username}` : "";
          return (
            <li key={captain.id} className="rounded-3xl bg-white p-4 ring-1 ring-line">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{captain.fullName}</h2>
                  <p className="text-sm text-slate-600">
                    {captain.email}
                    {captain.phone ? ` · ${formatPhone(captain.phone)}` : " · no mobile"}
                  </p>
                  {link ? <p className="mt-1 break-all font-mono text-sm">{link}</p> : null}
                  <p className="text-xs text-slate-500">{captain.active ? "Active" : "Paused"}</p>
                </div>
                {link ? <CopyButton value={link} /> : null}
              </div>
              <form action={updateAccountNameEmail} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <input type="hidden" name="id" value={captain.id} />
                <Input name="fullName" defaultValue={captain.fullName} aria-label={`Name for ${captain.fullName}`} required />
                <Input name="email" type="email" defaultValue={captain.email} aria-label={`Email for ${captain.fullName}`} required />
                <SubmitButton size="sm" variant="outline" pendingLabel="Saving…">
                  Save name and email
                </SubmitButton>
              </form>
              <p className="mt-1 text-xs text-slate-500">Email changes update their sign-in. The password is left as it is.</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
                <form action={resetCaptainPassword} className="flex gap-2">
                  <input type="hidden" name="id" value={captain.id} />
                  <Input name="password" type="text" placeholder="New password" minLength={8} aria-label={`New password for ${captain.fullName}`} required />
                  <SubmitButton size="sm" variant="outline" pendingLabel="…">
                    Reset
                  </SubmitButton>
                </form>
                <form action={setCaptainActive}>
                  <input type="hidden" name="id" value={captain.id} />
                  <input type="hidden" name="active" value={captain.active ? "false" : "true"} />
                  <SubmitButton size="sm" variant="outline" pendingLabel="…">
                    {captain.active ? "Deactivate" : "Reactivate"}
                  </SubmitButton>
                </form>
              </div>
            </li>
          );
        })}
      </ul>
      <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h2 className="font-semibold">Recent messages</h2>
        <p className="mt-1 text-sm text-slate-600">
          Players are texted when a captain presses Text confirm links, when a captain sends a blast, and when a skate is cancelled. Team, jersey, roster, and other status changes do not text or email anyone.{" "}
          {textsOn
            ? "Texts go out through Twilio when the person has a mobile number. Email is the fallback when they don't."
            : "SMS is off, so those sends email when the person has an address."}{" "}
          {resendOn ? "Resend is configured." : "RESEND_API_KEY is not set, so email is logged as a mock send."} Trial
          Twilio accounts only deliver to verified numbers. A failed text is logged here and does not stop the page.
        </p>
        {log.length === 0 ? <p className="mt-3 text-sm text-slate-500">Nothing sent yet.</p> : null}
        <ul className="mt-3 grid gap-2">
          {log.map((row) => (
            <li key={row.id} className="text-sm">
              <span className="font-semibold">{row.status}</span> · {row.channel} · {row.template} · {row.recipient}
              {row.providerId ? <span className="text-slate-500"> · {row.providerId}</span> : null}
              {row.error ? <span className="text-red-700"> · {row.error}</span> : null}
            </li>
          ))}
        </ul>
      </section>
      <details className="rounded-3xl bg-white p-4 text-sm ring-1 ring-line">
        <summary className="cursor-pointer font-semibold">Create captains in the Supabase dashboard</summary>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-slate-700">
          <li>Authentication → Users → Add user. Set email, password, and auto-confirm. Copy the user UUID.</li>
          <li>
            SQL editor: insert a profiles row with role captain, the username slug, an invite_token, and an unsubscribe_token. The share link is https://openskate.org/c/slug.
          </li>
          <li>Turn off “Allow new users to sign up” so the public cannot register.</li>
          <li>Or run npm run bootstrap:admin, then create captains on this page. The service role key stays on the server.</li>
        </ol>
      </details>
    </main>
  );
}
