import { refreshConnect, startConnect } from "@/app/actions";
import { Notice } from "@/components/brand";
import { SubmitButton } from "@/components/bits";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";
import { stripeConfigured, stripeEnabled } from "@/lib/stripe";
import { redirect } from "next/navigation";

export default async function ConnectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  if (!stripeEnabled()) {
    return (
      <>
        <h1 className="font-display text-4xl uppercase leading-none">Payouts</h1>
        <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
          <p className="text-sm text-slate-700">
            Stripe is off. Players pay cash at the rink or through the Venmo, PayPal, or Apple Cash instructions on your account. Joseph can turn card checkout on later without rebuilding this screen.
          </p>
        </section>
      </>
    );
  }
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || (profile.role !== "captain" && profile.role !== "admin")) redirect("/captains");
  if (one(query.return) === "1" || one(query.refresh) === "1") await refreshConnect();
  const account = await repo.getConnect(profile.id);

  return (
    <>
      <h1 className="font-display text-4xl uppercase leading-none">Payouts</h1>
      <Notice text={one(query.notice)} />
      <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <p className="text-sm text-slate-700">
          Skaters pay with Stripe Checkout. The charge goes to your connected account, minus an optional platform fee.
        </p>
        {account ? (
          <dl className="mt-4 grid gap-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Account</dt>
              <dd className="font-mono text-xs">{account.stripeAccountId}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Charges</dt>
              <dd>{account.chargesEnabled ? "Enabled" : "Not yet"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Payouts</dt>
              <dd>{account.payoutsEnabled ? "Enabled" : "Not yet"}</dd>
            </div>
          </dl>
        ) : (
          <p className="mt-3 text-sm text-slate-600">You haven&apos;t connected Stripe yet.</p>
        )}
        <form action={startConnect} className="mt-4">
          <SubmitButton pendingLabel="Opening Stripe…">{account ? "Continue setup" : "Connect with Stripe"}</SubmitButton>
        </form>
        {!stripeConfigured() ? (
          <p className="mt-3 text-xs text-slate-500">
            Stripe keys aren&apos;t set, so this marks a demo connected account and guest checkout stays on the mock pay page.
          </p>
        ) : null}
      </section>
    </>
  );
}
