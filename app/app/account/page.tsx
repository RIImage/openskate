import Link from "next/link";
import { redirect } from "next/navigation";
import { logout, savePaymentInstructions } from "@/app/actions";
import { Notice } from "@/components/brand";
import { CopyButton, SubmitButton } from "@/components/bits";
import { TextArea } from "@/components/ui/input";
import { captainLink } from "@/lib/env";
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
  if (!profile || profile.role !== "captain") redirect("/captains");
  const link = profile.username && profile.inviteToken ? captainLink(profile.username, profile.inviteToken) : null;

  return (
    <>
      <h1 className="font-display text-4xl uppercase leading-none">Account</h1>
      <Notice text={notice} />
      <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h2 className="text-lg font-semibold">{profile.fullName}</h2>
        <p className="text-sm text-slate-600">{profile.email}</p>
        {link ? (
          <div className="mt-4 grid gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Your captain link</p>
            <p className="break-all text-sm">{link}</p>
            <CopyButton value={link} />
          </div>
        ) : null}
        <form action={savePaymentInstructions} className="mt-4 grid gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">App payment instructions</p>
          <TextArea
            name="instructions"
            defaultValue={profile.paymentInstructions ?? ""}
            placeholder="Venmo @handle, PayPal link, Apple Cash number"
          />
          <SubmitButton size="sm" variant="outline" pendingLabel="Saving…">
            Save instructions
          </SubmitButton>
        </form>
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
