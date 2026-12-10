import Link from "next/link";
import { notFound } from "next/navigation";
import { startCheckout } from "@/app/actions";
import { Notice, Wordmark } from "@/components/brand";
import { SubmitButton } from "@/components/bits";
import { Pill } from "@/components/ui/badge";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";
import { stripeEnabled } from "@/lib/stripe";
import { formatUsd } from "@/shared/format";
import { paymentMethodLabel } from "@/shared/payments";
import { assignmentLabel, joinStatusLabel, priceForRole, roleLabel, roleSpotLine } from "@/shared/roster";
import { formatWhen } from "@/shared/time";

export default async function RequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await params;
  const query = await searchParams;
  const repo = await getRepo();
  const bundle = await repo.getJoinBundle(token);
  if (!bundle) notFound();
  const paid = bundle.roster?.paymentStatus === "paid" || one(query.paid) === "1";
  const method = bundle.roster?.paymentMethod ?? bundle.request.paymentMethod;
  const role = bundle.roster?.role ?? bundle.request.role;
  const price = priceForRole(bundle.skate, role);
  const checkoutOn = stripeEnabled() && method === "app" && price > 0;
  const due = bundle.roster ? await repo.dueForRoster(bundle.roster.id) : null;

  return (
    <main className="mx-auto grid min-h-screen max-w-lg gap-4 px-4 py-6">
      <Wordmark />
      <h1 className="font-display text-4xl uppercase leading-none">Your request</h1>
      <Notice text={one(query.notice) ?? (one(query.canceled) === "1" ? "Checkout was cancelled. You can pay when you're ready." : null)} />
      <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <p className="text-sm text-slate-500">{formatWhen(bundle.skate.startsAt)}</p>
        <h2 className="text-xl font-semibold">{bundle.skate.title}</h2>
        <p className="text-sm text-slate-600">
          {bundle.rink.name}, {bundle.rink.address}, {bundle.rink.city}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Pill tone={bundle.request.status === "approved" ? "good" : bundle.request.status === "declined" ? "out" : "warn"}>
            {joinStatusLabel(bundle.request.status)}
          </Pill>
          <Pill tone={role === "goalie" ? "ice" : undefined}>{roleLabel(role)}</Pill>
          <Pill>{assignmentLabel(bundle.team) ?? "Team not set"}</Pill>
          <Pill>{price <= 0 ? "No charge" : paymentMethodLabel(method)}</Pill>
          {paid ? <Pill tone="good">Paid</Pill> : null}
        </div>
        <p className="mt-3 text-sm text-slate-700">
          {bundle.request.status === "pending"
            ? `${bundle.captainName} has your ${roleLabel(role).toLowerCase()} request. ${joinStatusLabel("pending")}.`
            : bundle.request.status === "declined"
              ? "The captain couldn't take this one."
              : price <= 0
                ? roleSpotLine(role, 0) + " You're in."
                : paid
                  ? "You're paid and on the roster."
                  : method === "cash"
                    ? `Approved. Bring ${formatUsd(price)} cash to the rink.`
                    : `Approved. Pay ${formatUsd(price)} with the captain's app.`}
        </p>
        {due && due.totalCents > 0 ? (
          <p className="mt-3 rounded-2xl bg-amber-50 px-3 py-3 text-sm text-amber-950">
            You owe {formatUsd(due.totalCents)}
            {due.priorCents > 0 ? `, including ${formatUsd(due.priorCents)} from earlier skates` : ""}. Pay cash at the rink
            {due.instructions ? `, or ${due.instructions}` : ""}.
          </p>
        ) : null}
        {method === "app" && bundle.paymentInstructions ? (
          <p className="mt-3 rounded-2xl bg-ice px-3 py-3 text-sm">{bundle.paymentInstructions}</p>
        ) : null}
        {bundle.request.status === "approved" && !paid && checkoutOn ? (
          <form action={startCheckout} className="mt-4">
            <input type="hidden" name="token" value={token} />
            <SubmitButton variant="puck" pendingLabel="Opening checkout…">
              Pay {formatUsd(price)} with Stripe
            </SubmitButton>
          </form>
        ) : null}
      </section>
      <Link href="/skates" className="text-sm font-semibold text-glacier">
        More open spots
      </Link>
    </main>
  );
}
