import Link from "next/link";
import { notFound } from "next/navigation";
import { startCheckout } from "@/app/actions";
import { Notice, Wordmark } from "@/components/brand";
import { SubmitButton } from "@/components/bits";
import { Pill } from "@/components/ui/badge";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";
import { formatUsd } from "@/shared/format";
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
        <div className="mt-3 flex gap-2">
          <Pill tone={bundle.request.status === "approved" ? "good" : bundle.request.status === "declined" ? "out" : "warn"}>
            {bundle.request.status}
          </Pill>
          {paid ? <Pill tone="good">Paid</Pill> : null}
        </div>
        <p className="mt-3 text-sm text-slate-700">
          {bundle.request.status === "pending"
            ? `${bundle.captainName} has your request. You'll get an email when it's decided.`
            : bundle.request.status === "declined"
              ? "The captain couldn't take this one."
              : paid
                ? "You're paid and on the roster."
                : `Approved. Pay ${formatUsd(bundle.skate.priceCents)} to lock the spot.`}
        </p>
        {bundle.request.status === "approved" && !paid ? (
          <form action={startCheckout} className="mt-4">
            <input type="hidden" name="token" value={token} />
            <SubmitButton variant="puck" pendingLabel="Opening checkout…">
              Pay {formatUsd(bundle.skate.priceCents)}
            </SubmitButton>
          </form>
        ) : null}
      </section>
      <Link href="/" className="text-sm font-semibold text-glacier">
        More open spots
      </Link>
    </main>
  );
}
