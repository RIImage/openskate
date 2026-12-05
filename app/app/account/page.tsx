import Link from "next/link";
import { redirect } from "next/navigation";
import { logout, saveCaptainPhone, savePaymentInstructions } from "@/app/actions";
import { Notice } from "@/components/brand";
import { ChangePasswordForm } from "@/components/change-password-form";
import { CopyButton, SubmitButton } from "@/components/bits";
import { Input, TextArea } from "@/components/ui/input";
import { formatPhone } from "@/shared/phone";
import { captainShareUrl } from "@/lib/env";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";
import { stripeEnabled } from "@/lib/stripe";

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const notice = one((await searchParams).notice);
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || (profile.role !== "captain" && profile.role !== "admin")) redirect("/captains");
  const link = profile.username ? await captainShareUrl(profile.username) : null;

  return (
    <>
      <h1 className="font-display text-4xl uppercase leading-none">Account</h1>
      <Notice text={notice} />
      <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h2 className="text-lg font-semibold">{profile.fullName}</h2>
        <p className="text-sm text-slate-600">{profile.email}</p>
        <form action={saveCaptainPhone} className="mt-4 grid gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Your mobile</p>
          <p className="text-sm text-slate-600">New spot requests text this number. Goalie and skater requests are labeled differently.</p>
          <Input name="phone" type="tel" autoComplete="tel" defaultValue={formatPhone(profile.phone)} placeholder="(401) 555-1234" required />
          <SubmitButton size="sm" variant="outline" pendingLabel="Saving…">
            Save mobile
          </SubmitButton>
        </form>
        {link ? (
          <div className="mt-4 grid gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Your captain link</p>
            <p className="break-all text-sm">{link}</p>
            <CopyButton value={link} />
          </div>
        ) : null}
        <form action={savePaymentInstructions} className="mt-4 grid gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Venmo handle</p>
          <TextArea
            name="instructions"
            defaultValue={profile.paymentInstructions ?? ""}
            placeholder="Venmo @handle"
          />
          <p className="text-xs text-slate-500">Players pay cash or Venmo. PayPal and other apps are not shown to them.</p>
          <SubmitButton size="sm" variant="outline" pendingLabel="Saving…">
            Save instructions
          </SubmitButton>
        </form>
        <h2 className="mt-6 text-lg font-semibold">Change password</h2>
        <p className="mt-1 text-sm text-slate-600">Enter the password you use now, then choose a new one.</p>
        <ChangePasswordForm className="mt-3 grid gap-3" />
        <div className="mt-4 flex flex-wrap gap-2">
          {stripeEnabled() ? (
            <Link href="/app/connect" className="inline-flex h-11 items-center rounded-full bg-ink px-4 text-sm font-semibold text-white">
              Payouts
            </Link>
          ) : null}
          <form action={logout}>
            <SubmitButton variant="outline" pendingLabel="Signing out…">
              Sign out
            </SubmitButton>
          </form>
        </div>
      </section>
    </>
  );
}
